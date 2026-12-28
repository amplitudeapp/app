// Supabase Edge Function — Stripe webhook for both Stripe accounts (FR and UAE)
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// Secrets: STRIPE_WEBHOOK_SECRET (FR), STRIPE_WEBHOOK_SECRET_AE (UAE, optional), SETTINGS_ENCRYPTION_KEY
// The secret that verifies the signature decides which account sent the event.

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  getAllStripeClients,
  reconcileProfileSubscription,
  stripeCorsHeaders,
  syncLifetimePurchaseProfile,
  syncSubscriptionProfile,
} from '../_shared/stripeSubscription.ts';
import {
  resolveCheckoutEmail,
  resolveOrCreateUserFromStripeEmail,
} from '../_shared/stripeUser.ts';
import {
  checkoutEventStatus,
  decideSubscriptionEvent,
  type GuardDecision,
  type GuardProfile,
  invoiceSubscriptionId,
  stripeSecretSettingKey,
  type StripeAccount,
  type SubscriptionEventType,
  verifyWithEitherSecret,
} from '../_shared/stripeAccountGuard.ts';

type ProfileRow = GuardProfile & { id: string; email: string | null };

const PROFILE_COLUMNS = 'id, email, stripe_account, stripe_subscription_id, subscription_status';

function resolveUserId(metadata?: Stripe.Metadata | null, clientReferenceId?: string | null) {
  return metadata?.supabase_user_id ?? clientReferenceId ?? null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
  });
}

async function findProfileByCustomer(supabase: SupabaseClient, customerId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  if (error) console.error('[stripe-webhook] profile lookup by customer failed', customerId, error.code, error.message);
  return (data as ProfileRow | null) ?? null;
}

async function findProfileById(supabase: SupabaseClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
  if (error) console.error('[stripe-webhook] profile lookup failed', userId, error.code, error.message);
  return (data as ProfileRow | null) ?? null;
}

function decide(
  event: Stripe.Event,
  eventAccount: StripeAccount,
  eventSubId: string | null,
  eventSubStatus: string | null,
  profile: ProfileRow | null
): GuardDecision {
  const decision = decideSubscriptionEvent({
    eventAccount,
    eventType: event.type as SubscriptionEventType,
    eventSubId,
    eventSubStatus,
    profile,
  });
  if (decision === 'ignore') {
    console.log('[stripe-webhook] ignored', {
      eventId: event.id,
      type: event.type,
      eventAccount,
      profileAccount: profile?.stripe_account ?? null,
      userId: profile?.id ?? null,
      eventSubId,
      profileSubId: profile?.stripe_subscription_id ?? null,
    });
  }
  return decision;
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
      const settingKey = stripeSecretSettingKey(eventAccount);
      const { data: stripeSetting } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', settingKey)
        .maybeSingle();

      const error = stripeSetting?.value
        ? `${settingKey} cannot be decrypted. SETTINGS_ENCRYPTION_KEY on Supabase must match the key used when saving Stripe in admin. Re-save the Stripe key after aligning keys.`
        : `Stripe not configured. Add ${settingKey} in admin Settings.`;

      return json({ error }, 500);
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      let userId = resolveUserId(session.metadata, session.client_reference_id);
      const subscriptionId =
        typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
      const customerId =
        typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;

      const checkoutEmail = await resolveCheckoutEmail(stripe, session);

      if (!userId) {
        if (checkoutEmail) {
          userId = await resolveOrCreateUserFromStripeEmail(supabase, checkoutEmail, customerId);
        }
      }

      const profile = userId ? await findProfileById(supabase, userId) : null;
      const decision = userId
        ? decide(event, eventAccount, subscriptionId ?? null, checkoutEventStatus(session), profile)
        : 'apply';

      if (decision === 'ignore') {
        // Logged by decide().
      } else if (userId && subscriptionId) {
        await syncSubscriptionProfile(supabase, stripe, userId, subscriptionId, customerId, {
          notifyAdmin: true,
          encryptionKey,
          account: eventAccount,
          clients,
        });
      } else if (
        userId &&
        session.mode === 'payment' &&
        session.payment_status === 'paid'
      ) {
        await syncLifetimePurchaseProfile(supabase, stripe, userId, customerId, session, {
          notifyAdmin: true,
          encryptionKey,
          account: eventAccount,
        });
      } else {
        console.error('[stripe-webhook] checkout.session.completed could not sync profile', {
          userId,
          subscriptionId,
          mode: session.mode,
          paymentStatus: session.payment_status,
          hasEmail: Boolean(checkoutEmail),
          customerId,
          sessionId: session.id,
          eventAccount,
        });
      }
    }

    if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
      let userId = resolveUserId(subscription.metadata);
      let profile: ProfileRow | null = null;

      if (!userId && customerId) {
        profile = await findProfileByCustomer(supabase, customerId);
        userId = profile?.id ?? null;
      }

      if (!userId && customerId) {
        try {
          const customer = await stripe.customers.retrieve(customerId);
          if (!customer.deleted && customer.email) {
            userId = await resolveOrCreateUserFromStripeEmail(supabase, customer.email, customerId);
          }
        } catch (error) {
          console.error('[stripe-webhook] customer lookup failed', error);
        }
      }

      if (userId) {
        profile ??= await findProfileById(supabase, userId);
        if (decide(event, eventAccount, subscription.id, subscription.status, profile) !== 'ignore') {
          const isNew = event.type === 'customer.subscription.created';
          await syncSubscriptionProfile(supabase, stripe, userId, subscription.id, customerId, {
            notifyAdmin: isNew,
            encryptionKey,
            account: eventAccount,
            clients,
          });
        }
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
      const userId = subscription.metadata?.supabase_user_id ?? null;

      const profile = userId
        ? await findProfileById(supabase, userId)
        : customerId
          ? await findProfileByCustomer(supabase, customerId)
          : null;

      if (profile && decide(event, eventAccount, subscription.id, subscription.status, profile) !== 'ignore') {
        await reconcileProfileSubscription(supabase, clients, profile.id, customerId, profile.email);
      }
    }

    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        const profile = await findProfileByCustomer(supabase, customerId);
        if (profile && decide(event, eventAccount, invoiceSubscriptionId(invoice), null, profile) !== 'ignore') {
          await reconcileProfileSubscription(supabase, clients, profile.id, customerId, profile.email);
        }
      }
    }

    return json({ received: true });
  } catch (error) {
    console.error('[stripe-webhook] unhandled error:', error);
    return json({ error: String(error) }, 500);
  }
});
