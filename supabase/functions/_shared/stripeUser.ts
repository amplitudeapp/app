import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import type Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { nextCustomerId } from './stripeAccountGuard.ts';

export type ProfileAuthRow = {
  id: string;
  email: string | null;
  password_set_at: string | null;
  subscription_status: string | null;
  subscription_expires_at: string | null;
  stripe_customer_id: string | null;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPremiumProfile(profile: Pick<ProfileAuthRow, 'subscription_status' | 'subscription_expires_at'>): boolean {
  const status = profile.subscription_status;
  if (status !== 'active' && status !== 'trial') return false;
  if (!profile.subscription_expires_at) return true;
  return new Date(profile.subscription_expires_at).getTime() > Date.now();
}

export async function findProfileByEmail(
  admin: SupabaseClient,
  email: string
): Promise<ProfileAuthRow | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const { data, error } = await admin
    .from('profiles')
    .select('id, email, password_set_at, subscription_status, subscription_expires_at, stripe_customer_id')
    .ilike('email', normalized)
    .maybeSingle();

  if (error) {
    console.error('[stripeUser] findProfileByEmail failed', error.message);
    return null;
  }

  return data as ProfileAuthRow | null;
}

export async function resolveAuthUserIdByEmail(
  admin: SupabaseClient,
  email: string
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const profile = await findProfileByEmail(admin, normalized);
  if (profile?.id) return profile.id;

  const { data: rpcId, error: rpcError } = await admin.rpc('get_auth_user_id_by_email', {
    p_email: normalized,
  });

  if (rpcError) {
    console.error('[stripeUser] get_auth_user_id_by_email failed', rpcError.message);
  }

  if (typeof rpcId === 'string' && rpcId) return rpcId;

  return null;
}

export async function resolveOrCreateUserFromStripeEmail(
  admin: SupabaseClient,
  email: string,
  customerId?: string | null
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  let userId = await resolveAuthUserIdByEmail(admin, normalized);

  if (!userId) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: normalized,
      email_confirm: true,
      user_metadata: { signup_source: 'stripe' },
    });

    if (error) {
      console.warn('[stripeUser] createUser failed, retry lookup:', error.message);
      userId = await resolveAuthUserIdByEmail(admin, normalized);
      if (!userId) {
        console.error('[stripeUser] could not resolve user after create failure');
        return null;
      }
    } else {
      userId = created.user.id;
    }
  }

  const patch: Record<string, unknown> = {
    id: userId,
    email: normalized,
    updated_at: new Date().toISOString(),
  };
  if (customerId) {
    const { data: existing } = await admin
      .from('profiles')
      .select('stripe_customer_id')
      .eq('id', userId)
      .maybeSingle();
    const nextId = nextCustomerId(existing?.stripe_customer_id, customerId);
    if (nextId) {
      patch.stripe_customer_id = nextId;
    } else {
      console.warn('[stripeUser] kept the stored Stripe customer, ignored another one', {
        userId,
        stored: existing?.stripe_customer_id,
        incoming: customerId,
      });
    }
  }

  // Upsert: le trigger handle_new_user peut être en retard, ou absent sur certains users.
  const { error: profileError } = await admin.from('profiles').upsert(patch, { onConflict: 'id' });
  if (profileError) {
    console.error('[stripeUser] profile upsert failed', profileError.message);
  }

  return userId;
}

export async function resolveCheckoutEmail(
  stripe: Stripe,
  session: Stripe.Checkout.Session
): Promise<string | null> {
  // Payment Links one-time : l'email est souvent ici, pas dans customer_email.
  const detailsEmail = session.customer_details?.email;
  if (detailsEmail) return normalizeEmail(detailsEmail);

  if (session.customer_email) return normalizeEmail(session.customer_email);

  const customerId =
    typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;

  if (customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId);
      if (!customer.deleted) {
        const email = 'email' in customer ? customer.email : null;
        if (email) return normalizeEmail(email);
      }
    } catch (error) {
      console.error('[stripeUser] resolveCheckoutEmail customer lookup failed', error);
    }
  }

  // Dernier recours : email du PaymentIntent (souvent présent sur les liens one-time).
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  if (paymentIntentId) {
    try {
      const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (paymentIntent.receipt_email) {
        return normalizeEmail(paymentIntent.receipt_email);
      }
    } catch (error) {
      console.error('[stripeUser] resolveCheckoutEmail payment_intent lookup failed', error);
    }
  }

  return null;
}
