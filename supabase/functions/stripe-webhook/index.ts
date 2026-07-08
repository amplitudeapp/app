// Supabase Edge Function — Stripe webhook
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// Secrets: STRIPE_WEBHOOK_SECRET, SETTINGS_ENCRYPTION_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  getStripeClient,
  reconcileProfileSubscription,
  stripeCorsHeaders,
  syncLifetimePurchaseProfile,
  syncSubscriptionProfile,
} from '../_shared/stripeSubscription.ts';
import {
  resolveCheckoutEmail,
  resolveOrCreateUserFromStripeEmail,
} from '../_shared/stripeUser.ts';

function resolveUserId(metadata?: Stripe.Metadata | null, clientReferenceId?: string | null) {
  return metadata?.supabase_user_id ?? clientReferenceId ?? null;
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: stripeCorsHeaders });
    }

    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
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
      return new Response(JSON.stringify({ error: 'Missing environment variables', missing }), {
        status: 500,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const stripe = await getStripeClient(supabase, encryptionKey);

    if (!stripe) {
      const { data: stripeSetting } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'stripe_secret_key')
        .maybeSingle();

      const error = stripeSetting?.value
        ? 'stripe_secret_key cannot be decrypted. SETTINGS_ENCRYPTION_KEY on Supabase must match the key used when saving Stripe in admin. Re-save the Stripe key after aligning keys.'
        : 'Stripe not configured. Add stripe_secret_key in admin Settings.';

      return new Response(JSON.stringify({ error }), {
        status: 500,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const signature = req.headers.get('stripe-signature');
    const payload = await req.text();

    if (!signature) {
      return new Response(JSON.stringify({ error: 'Missing signature' }), {
        status: 400,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(payload, signature, webhookSecret);
    } catch (error) {
      return new Response(JSON.stringify({ error: String(error) }), {
        status: 400,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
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

      if (userId && subscriptionId) {
        await syncSubscriptionProfile(supabase, stripe, userId, subscriptionId, customerId, {
          notifyAdmin: true,
          encryptionKey,
        });
      } else if (
        userId &&
        session.mode === 'payment' &&
        session.payment_status === 'paid'
      ) {
        await syncLifetimePurchaseProfile(supabase, stripe, userId, customerId, session, {
          notifyAdmin: true,
          encryptionKey,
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
        });
      }
    }

    if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
      const subscription = event.data.object as Stripe.Subscription;
      let userId = resolveUserId(subscription.metadata);

      if (!userId && typeof subscription.customer === 'string') {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', subscription.customer)
          .maybeSingle();
        userId = profile?.id ?? null;
      }

      if (!userId && typeof subscription.customer === 'string') {
        try {
          const customer = await stripe.customers.retrieve(subscription.customer);
          if (!customer.deleted && customer.email) {
            userId = await resolveOrCreateUserFromStripeEmail(
              supabase,
              customer.email,
              subscription.customer
            );
          }
        } catch (error) {
          console.error('[stripe-webhook] customer lookup failed', error);
        }
      }

      if (userId) {
        const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
        const isNew = event.type === 'customer.subscription.created';
        await syncSubscriptionProfile(supabase, stripe, userId, subscription.id, customerId, {
          notifyAdmin: isNew,
          encryptionKey,
        });
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription;
      let userId = subscription.metadata?.supabase_user_id ?? null;

      if (!userId && typeof subscription.customer === 'string') {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', subscription.customer)
          .maybeSingle();
        userId = profile?.id ?? null;
      }

      if (userId) {
        const customerId =
          typeof subscription.customer === 'string' ? subscription.customer : null;
        const { data: profile } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', userId)
          .maybeSingle();
        await reconcileProfileSubscription(
          supabase,
          stripe,
          userId,
          customerId,
          profile?.email
        );
      }
    }

    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, email')
          .eq('stripe_customer_id', customerId)
          .maybeSingle();

        if (profile?.id) {
          await reconcileProfileSubscription(
            supabase,
            stripe,
            profile.id,
            customerId,
            profile.email
          );
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[stripe-webhook] unhandled error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
