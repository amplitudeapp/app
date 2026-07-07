import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { decryptSetting } from './settingsCrypto.ts';
import {
  formatAmount,
  planLabelFromSubscription,
  sendSubscriptionAdminNotification,
} from './subscriptionNotify.ts';
import { normalizeEmail, resolveCheckoutEmail } from './stripeUser.ts';

export { decryptSetting };

export const stripeCorsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function mapStatus(status: Stripe.Subscription.Status): string {
  if (status === 'trialing') return 'trial';
  if (status === 'active') return 'active';
  if (status === 'past_due' || status === 'unpaid') return 'expired';
  return 'none';
}

export async function getStripeClient(
  supabase: SupabaseClient,
  encryptionKey: string
): Promise<Stripe | null> {
  const { data: setting } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'stripe_secret_key')
    .maybeSingle();

  if (!setting?.value) return null;

  const normalizedKey = encryptionKey.trim();
  if (!normalizedKey) return null;

  try {
    const stripeSecret = await decryptSetting(setting.value, normalizedKey);
    return new Stripe(stripeSecret, { apiVersion: '2025-02-24.acacia' });
  } catch (error) {
    console.error('[stripe] Failed to decrypt stripe_secret_key:', error);
    return null;
  }
}

async function resolveDbStripeProduct(
  supabase: SupabaseClient,
  stripeProductRef?: string | null,
  metadataProductId?: string | null
) {
  if (metadataProductId) {
    const { data: byId } = await supabase
      .from('stripe_products')
      .select('id, name, billing_type')
      .eq('id', metadataProductId)
      .maybeSingle();
    if (byId) return byId;
  }

  if (!stripeProductRef) return null;

  const { data: byStripeId } = await supabase
    .from('stripe_products')
    .select('id, name, billing_type')
    .eq('stripe_product_id', stripeProductRef)
    .maybeSingle();

  return byStripeId;
}

/** Accès à vie déjà enregistré en base (utile si Stripe ne renvoie plus la session checkout). */
export async function hasLifetimeAccessInDb(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_status, subscription_plan')
    .eq('id', userId)
    .maybeSingle();

  if (
    profile?.subscription_plan === 'lifetime' &&
    (profile.subscription_status === 'active' || profile.subscription_status === 'trial')
  ) {
    return true;
  }

  const { data: lifetimeRows } = await supabase
    .from('subscriptions')
    .select('id, stripe_products(billing_type)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .is('stripe_subscription_id', null)
    .is('expires_at', null);

  return (lifetimeRows ?? []).some((row) => {
    const linked = row.stripe_products as { billing_type?: string } | { billing_type?: string }[] | null;
    const product = Array.isArray(linked) ? linked[0] : linked;
    return product?.billing_type === 'lifetime' || product?.billing_type == null;
  });
}

async function restoreLifetimeFromDb(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  await supabase
    .from('profiles')
    .update({
      subscription_status: 'active',
      subscription_expires_at: null,
      subscription_plan: 'lifetime',
      stripe_subscription_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
}

/** Recalcule le statut premium : à vie prioritaire, puis abonnement récurrent actif. */
export async function reconcileProfileSubscription(
  supabase: SupabaseClient,
  stripe: Stripe,
  userId: string,
  customerId: string | null,
  email?: string | null
): Promise<{ active: boolean; status: string; plan?: string }> {
  if (customerId || email) {
    const lifetimeSession = await findLifetimeCheckoutSession(stripe, customerId, email);
    if (lifetimeSession) {
      const resolvedCustomerId =
        customerId ??
        (typeof lifetimeSession.customer === 'string'
          ? lifetimeSession.customer
          : lifetimeSession.customer?.id ?? null);
      await syncLifetimePurchaseProfile(
        supabase,
        stripe,
        userId,
        resolvedCustomerId,
        lifetimeSession
      );
      return { active: true, status: 'active', plan: 'lifetime' };
    }

    const resolvedCustomerId =
      customerId ?? (email ? await resolveStripeCustomerId(stripe, supabase, userId, email) : null);

    if (resolvedCustomerId) {
      const subscription = await findPremiumSubscription(stripe, resolvedCustomerId);
      if (subscription) {
        await syncSubscriptionProfile(
          supabase,
          stripe,
          userId,
          subscription.id,
          resolvedCustomerId
        );
        const status = subscription.status === 'trialing' ? 'trial' : 'active';
        return { active: true, status };
      }
    }
  }

  if (await hasLifetimeAccessInDb(supabase, userId)) {
    await restoreLifetimeFromDb(supabase, userId);
    return { active: true, status: 'active', plan: 'lifetime' };
  }

  await supabase
    .from('profiles')
    .update({
      subscription_status: 'none',
      subscription_expires_at: null,
      subscription_plan: null,
      stripe_subscription_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  return { active: false, status: 'none' };
}

export async function syncSubscriptionProfile(
  supabase: SupabaseClient,
  stripe: Stripe,
  userId: string,
  subscriptionId: string,
  customerId?: string | null,
  options?: { notifyAdmin?: boolean; encryptionKey?: string | null }
) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const resolvedCustomerId =
    customerId ??
    (typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id ?? null);

  if (subscription.status !== 'active' && subscription.status !== 'trialing') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .maybeSingle();
    await reconcileProfileSubscription(
      supabase,
      stripe,
      userId,
      resolvedCustomerId,
      profile?.email
    );
    return;
  }

  const item = subscription.items.data[0];
  const periodEnd = subscription.current_period_end ?? item?.current_period_end ?? null;
  const expiresAt = periodEnd ? new Date(periodEnd * 1000).toISOString() : null;

  const mappedStatus = mapStatus(subscription.status);
  const interval = item?.price?.recurring?.interval;
  const stripeProductRef =
    typeof item?.price?.product === 'string'
      ? item.price.product
      : item?.price?.product?.id ?? null;

  const dbProduct = await resolveDbStripeProduct(
    supabase,
    stripeProductRef,
    subscription.metadata?.stripe_product_id ?? null
  );

  const payload: Record<string, unknown> = {
    stripe_subscription_id: subscription.id,
    subscription_status: mappedStatus,
    subscription_expires_at: expiresAt,
    subscription_plan: dbProduct?.billing_type ?? (interval === 'year' ? 'annual' : 'monthly'),
    updated_at: new Date().toISOString(),
  };

  if (customerId) {
    payload.stripe_customer_id = customerId;
  } else if (typeof subscription.customer === 'string') {
    payload.stripe_customer_id = subscription.customer;
  }

  const { error: profileError } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (profileError) {
    console.error('[stripe] profile update failed:', profileError.message, payload);
    throw new Error(`profile update: ${profileError.message}`);
  }

  const { error: subError } = await supabase.from('subscriptions').upsert(
    {
      user_id: userId,
      product_id: stripeProductRef ?? 'stripe_subscription',
      platform: 'web',
      status: 'active',
      stripe_subscription_id: subscription.id,
      stripe_price_id: item?.price?.id ?? null,
      stripe_product_id: dbProduct?.id ?? null,
      expires_at: expiresAt,
    },
    { onConflict: 'user_id,product_id' }
  );
  if (subError) {
    console.error('[stripe] subscriptions upsert failed:', subError.message);
  }

  if (
    options?.notifyAdmin &&
    options.encryptionKey &&
    (subscription.status === 'active' || subscription.status === 'trialing')
  ) {
    try {
      await sendSubscriptionAdminNotification(supabase, options.encryptionKey, {
        userId,
        planLabel: dbProduct?.name ?? planLabelFromSubscription(subscription),
        amountLabel: formatAmount(subscription),
      });
    } catch (error) {
      console.error('[stripe] admin notification failed:', error);
    }
  }
}

export async function syncLifetimePurchaseProfile(
  supabase: SupabaseClient,
  stripe: Stripe,
  userId: string,
  customerId: string | null,
  session: Stripe.Checkout.Session,
  options?: { notifyAdmin?: boolean; encryptionKey?: string | null }
) {
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 1,
    expand: ['data.price'],
  });
  const item = lineItems.data[0];
  const price = item?.price;
  const priceId = typeof price === 'string' ? price : price?.id ?? null;
  const stripeProductRef =
    price && typeof price !== 'string' && price.product
      ? typeof price.product === 'string'
        ? price.product
        : price.product.id
      : null;

  const dbProduct = await resolveDbStripeProduct(supabase, stripeProductRef, session.metadata?.stripe_product_id);
  const isOneTimePrice =
    price && typeof price !== 'string' && price.type === 'one_time';
  const subscriptionPlan =
    dbProduct?.billing_type === 'lifetime' || isOneTimePrice
      ? 'lifetime'
      : dbProduct?.billing_type ?? 'lifetime';

  const payload: Record<string, unknown> = {
    stripe_subscription_id: null,
    subscription_status: 'active',
    subscription_expires_at: null,
    subscription_plan: subscriptionPlan,
    updated_at: new Date().toISOString(),
  };
  if (customerId) payload.stripe_customer_id = customerId;

  const { error: profileError } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (profileError) {
    console.error('[stripe] lifetime profile update failed:', profileError.message, payload);
    throw new Error(`lifetime profile update: ${profileError.message}`);
  }

  const amount =
    price && typeof price !== 'string' && price.unit_amount != null
      ? price.unit_amount / 100
      : 0;

  const { error: subError } = await supabase.from('subscriptions').upsert(
    {
      user_id: userId,
      product_id: stripeProductRef ?? 'stripe_lifetime',
      platform: 'web',
      status: 'active',
      stripe_subscription_id: null,
      stripe_price_id: priceId,
      stripe_product_id: dbProduct?.id ?? null,
      price_monthly: amount,
      currency: price && typeof price !== 'string' ? (price.currency ?? 'eur').toUpperCase() : 'EUR',
      expires_at: null,
      started_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,product_id' }
  );
  if (subError) {
    console.error('[stripe] lifetime subscriptions upsert failed:', subError.message);
  }

  if (options?.notifyAdmin && options.encryptionKey) {
    try {
      const amountLabel =
        price && typeof price !== 'string' && price.unit_amount != null
          ? `${(price.unit_amount / 100).toFixed(2)} ${(price.currency ?? 'eur').toUpperCase()} · à vie`
          : null;
      await sendSubscriptionAdminNotification(supabase, options.encryptionKey, {
        userId,
        planLabel: dbProduct?.name ?? 'À vie',
        amountLabel,
      });
    } catch (error) {
      console.error('[stripe] lifetime admin notification failed:', error);
    }
  }
}

export async function resolveStripeCustomerId(
  stripe: Stripe,
  supabase: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<string | null> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('stripe_customer_id')
    .eq('id', userId)
    .maybeSingle();

  if (profile?.stripe_customer_id) return profile.stripe_customer_id;
  if (!email) return null;

  const customers = await stripe.customers.list({ email, limit: 1 });
  const customerId = customers.data[0]?.id ?? null;
  if (customerId) {
    await supabase
      .from('profiles')
      .update({ stripe_customer_id: customerId, updated_at: new Date().toISOString() })
      .eq('id', userId);
  }
  return customerId;
}

export async function findPremiumSubscription(
  stripe: Stripe,
  customerId: string
): Promise<Stripe.Subscription | null> {
  const subs = await stripe.subscriptions.list({
    customer: customerId,
    status: 'all',
    limit: 20,
    expand: ['data.items'],
  });

  const premium = subs.data.find(
    (sub) => sub.status === 'active' || sub.status === 'trialing'
  );
  return premium ?? null;
}

export async function findLifetimeCheckoutSession(
  stripe: Stripe,
  customerId: string | null,
  email?: string | null
): Promise<Stripe.Checkout.Session | null> {
  const customerIds = new Set<string>();
  if (customerId) customerIds.add(customerId);

  if (email) {
    const customers = await stripe.customers.list({ email: email.trim().toLowerCase(), limit: 10 });
    for (const customer of customers.data) {
      customerIds.add(customer.id);
    }
  }

  const candidates: Stripe.Checkout.Session[] = [];

  for (const id of customerIds) {
    const sessions = await stripe.checkout.sessions.list({
      customer: id,
      limit: 100,
      status: 'complete',
    });
    candidates.push(...sessions.data);
  }

  const paidPayments = candidates
    .filter((session) => session.mode === 'payment' && session.payment_status === 'paid')
    .sort((a, b) => b.created - a.created);

  return paidPayments[0] ?? null;
}

export async function activateCheckoutSession(
  supabase: SupabaseClient,
  stripe: Stripe,
  userId: string,
  authEmail: string | null | undefined,
  sessionId: string,
  options?: { notifyAdmin?: boolean; encryptionKey?: string | null }
): Promise<{ active: boolean; status: string; plan?: string; error?: string }> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['subscription'],
  });

  const sessionUserId =
    (session.metadata as Record<string, string> | null)?.supabase_user_id ??
    session.client_reference_id ??
    null;

  if (sessionUserId && sessionUserId !== userId) {
    return { active: false, status: 'none', error: 'Session does not belong to user' };
  }

  if (!sessionUserId) {
    const checkoutEmail = await resolveCheckoutEmail(stripe, session);
    const normalizedAuth = authEmail ? normalizeEmail(authEmail) : null;
    if (!checkoutEmail || !normalizedAuth || checkoutEmail !== normalizedAuth) {
      return { active: false, status: 'none', error: 'Session does not belong to user' };
    }
  }

  if (session.payment_status !== 'paid' && session.status !== 'complete') {
    return { active: false, status: 'pending' };
  }

  const customerId =
    typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;

  if (session.mode === 'payment') {
    await syncLifetimePurchaseProfile(supabase, stripe, userId, customerId, session, {
      notifyAdmin: options?.notifyAdmin,
      encryptionKey: options?.encryptionKey,
    });
    return { active: true, status: 'active', plan: 'lifetime' };
  }

  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;

  if (!subscriptionId) {
    return { active: false, status: 'none', error: 'No subscription on session' };
  }

  await syncSubscriptionProfile(supabase, stripe, userId, subscriptionId, customerId, {
    notifyAdmin: options?.notifyAdmin,
    encryptionKey: options?.encryptionKey,
  });

  return { active: true, status: 'active' };
}

export type SupabaseAdmin = ReturnType<typeof createClient>;
