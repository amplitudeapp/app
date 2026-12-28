// Supabase Edge Function — Stripe webhook for both Stripe accounts (FR and UAE)
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// Secrets: STRIPE_WEBHOOK_SECRET (FR), STRIPE_WEBHOOK_SECRET_AE (UAE, optional), SETTINGS_ENCRYPTION_KEY
// The secret that verifies the signature decides which account sent the event.

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  flagUnprovenSubscription,
  getAllStripeClients,
  reconcileProfileSubscription,
  stripeCorsHeaders,
  syncLifetimePurchaseProfile,
  syncSubscriptionProfile,
  unprovenSubscriptionAlerter,
} from '../_shared/stripeSubscription.ts';
import {
  resolveCheckoutEmail,
  resolveOrCreateUserFromStripeEmail,
} from '../_shared/stripeUser.ts';
import { stripeSecretSettingKey, type StripeAccount, verifyWithEitherSecret } from '../_shared/stripeAccountGuard.ts';
import { routeStripeEvent, type WebhookProfile } from '../_shared/stripeWebhookRoute.ts';

const PROFILE_COLUMNS = 'id, email, stripe_account, stripe_subscription_id, subscription_status, stripe_customer_id';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
  });
}

async function findProfileByCustomer(supabase: SupabaseClient, customerId: string): Promise<WebhookProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  if (error) console.error('[stripe-webhook] profile lookup by customer failed', customerId, error.code, error.message);
  return (data as WebhookProfile | null) ?? null;
}

async function findProfileById(supabase: SupabaseClient, userId: string): Promise<WebhookProfile | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
  if (error) console.error('[stripe-webhook] profile lookup failed', userId, error.code, error.message);
  return (data as WebhookProfile | null) ?? null;
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: stripeCorsHeaders });
    }

    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
    const webhookSecretAe = Deno.env.get('STRIPE_WEBHOOK_SECRET_AE');
    const encryptionKey = Deno.env.get('SETTINGS_ENCRYPTION_KEY')?.trim() ?? '';
    const supabaseUrl = getSupabaseUrl();
    const serviceRoleKey = getSecretKey();

    if (!webhookSecret || !encryptionKey || !supabaseUrl || !serviceRoleKey) {
      const missing = [
        !webhookSecret ? 'STRIPE_WEBHOOK_SECRET' : null,
        !encryptionKey ? 'SETTINGS_ENCRYPTION_KEY' : null,
        !supabaseUrl ? 'SUPABASE_URL' : null,
        !serviceRoleKey ? 'SERVICE_ROLE_KEY' : null,
      ].filter(Boolean);
      console.error('[stripe-webhook] Missing secrets:', missing.join(', '));
      return json({ error: 'Missing environment variables', missing }, 500);
    }

    const signature = req.headers.get('stripe-signature');
    const payload = await req.text();

    if (!signature) {
      return json({ error: 'Missing signature' }, 400);
    }

    let event: Stripe.Event;
    let eventAccount: StripeAccount;
    try {
      ({ event, account: eventAccount } = await verifyWithEitherSecret(
        (secret) => Stripe.webhooks.constructEventAsync(payload, signature, secret),
        [
          { account: 'fr', secret: webhookSecret },
          { account: 'ae', secret: webhookSecretAe },
        ]
      ));
    } catch (error) {
      return json({ error: String(error) }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const clients = await getAllStripeClients(supabase, encryptionKey);
    const stripe = clients[eventAccount];

    if (!stripe) {
      return json({ error: `Stripe not configured. Add ${stripeSecretSettingKey(eventAccount)} in admin Settings.` }, 500);
    }

    const route = await routeStripeEvent(event, eventAccount, {
      profileById: (userId) => findProfileById(supabase, userId),
      profileByCustomer: (customerId) => findProfileByCustomer(supabase, customerId),
      checkoutEmail: (session) => resolveCheckoutEmail(stripe, session as Stripe.Checkout.Session),
      customerEmail: async (customerId) => {
        try {
          const customer = await stripe.customers.retrieve(customerId);
          return !customer.deleted && customer.email ? customer.email : null;
        } catch (error) {
          console.error('[stripe-webhook] customer lookup failed', error);
          return null;
        }
      },
      userIdFromEmail: (email) => resolveOrCreateUserFromStripeEmail(supabase, email),
    });

    const alert = unprovenSubscriptionAlerter(supabase, encryptionKey);

    if (route.kind === 'ignore') {
      console.log('[stripe-webhook] ignored', route.log);
      if (route.unproven) {
        // Paid, live and billing, but not proven to be hers: never linked, always reported.
        const { userId, ...found } = route.unproven;
        await flagUnprovenSubscription(supabase, userId, found, alert);
      }
    } else if (route.kind === 'sync_subscription') {
      await syncSubscriptionProfile(supabase, stripe, route.userId, route.subscriptionId, route.customerId, {
        notifyAdmin: route.notifyAdmin,
        encryptionKey,
        account: route.account,
        clients,
      });
    } else if (route.kind === 'sync_lifetime') {
      await syncLifetimePurchaseProfile(
        supabase,
        stripe,
        route.userId,
        route.customerId,
        route.session as Stripe.Checkout.Session,
        { notifyAdmin: true, encryptionKey, account: route.account }
      );
    } else if (route.kind === 'reconcile') {
      await reconcileProfileSubscription(supabase, clients, route.userId, route.customerId, route.email, { alert });
    } else if (route.reason) {
      console.error('[stripe-webhook]', route.reason);
    }

    return json({ received: true });
  } catch (error) {
    console.error('[stripe-webhook] unhandled error:', error);
    return json({ error: String(error) }, 500);
  }
});
