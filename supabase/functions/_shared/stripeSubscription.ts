import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { decryptSetting } from './settingsCrypto.ts';
import {
  formatAmount,
  planLabelFromSubscription,
  sendSubscriptionAdminNotification,
} from './subscriptionNotify.ts';
import { normalizeEmail, resolveCheckoutEmail } from './stripeUser.ts';
import {
  type AccountFindings,
  canReconcileWith,
  type DbAccess,
  hasLinkedLifetime,
  hasStripeAccess,
  isActiveAdminGrant,
  isSameMember,
  isResourceMissing,
  normalisedMonthlyPrice,
  pendingSubscriptionUpdate,
  pickActiveAcrossAccounts,
  recurringLinkFor,
  STRIPE_ACCOUNTS_BY_PREFERENCE,
  type StripeAccount,
  stripeAccountPatch,
  unprovenLiveSubscription,
  stripeSecretSettingKey,
  subscriptionLinkFor,
} from './stripeAccountGuard.ts';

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

export type StripeClients = Partial<Record<StripeAccount, Stripe>>;

/** A live UAE subscription that bills a member's email but is not proven to be hers. */
export type UnprovenSubscriptionAlert = {
  userId: string;
  account: StripeAccount;
  subscriptionId: string;
  customerId: string | null;
  storedCustomerId: string | null;
};

export type ReconcileOptions = {
  alert?: (alert: UnprovenSubscriptionAlert) => Promise<void>;
};

/** Tells the admin by the usual subscription notification, worded as a support action. */
export function unprovenSubscriptionAlerter(
  supabase: SupabaseClient,
  encryptionKey: string | null | undefined
): (alert: UnprovenSubscriptionAlert) => Promise<void> {
  return async (alert) => {
    console.error('[stripe] live UAE subscription not proven to be this member, support must link or refund it', alert);
    if (!encryptionKey) return;
    await sendSubscriptionAdminNotification(supabase, encryptionKey, {
      userId: alert.userId,
      planLabel: 'ACTION SUPPORT : abonnement UAE payé mais non relié au compte',
      amountLabel: `abonnement ${alert.subscriptionId} · client ${alert.customerId ?? '?'} · client enregistré ${
        alert.storedCustomerId ?? 'aucun'
      }`,
    });
  };
}

/**
 * Records the unproven subscription apart from the billing columns and alerts once.
 * The pending columns are read on their own so a missing column never hides stripe_account.
 */
export async function flagUnprovenSubscription(
  supabase: SupabaseClient,
  userId: string,
  found: Omit<UnprovenSubscriptionAlert, 'userId'> | null,
  alert?: ReconcileOptions['alert']
): Promise<void> {
  const { data: stored, error: readError } = await supabase
    .from('profiles')
    .select('pending_ae_subscription_id')
    .eq('id', userId)
    .maybeSingle();
  if (readError) console.error('[stripe] pending subscription read failed:', readError.message);

  const update = pendingSubscriptionUpdate(stored ?? null, found);
  if (!update) return;

  const { error } = await supabase
    .from('profiles')
    .update({
      ...update.patch,
      pending_ae_flagged_at: found ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
  if (error) console.error('[stripe] pending subscription write failed:', error.message);

  if (update.alert && found) {
    const payload = { userId, ...found };
    try {
      if (alert) await alert(payload);
      else console.error('[stripe] unproven UAE subscription, no alert channel', payload);
    } catch (alertError) {
      console.error('[stripe] unproven subscription alert failed:', alertError, payload);
    }
  }
}

export type SyncOptions = {
  notifyAdmin?: boolean;
  encryptionKey?: string | null;
  /** Account the subscription lives on; 'ae' moves the member to AE in the same update. */
  account?: StripeAccount;
  /** Every configured client, so a fallback reconcile sees both accounts. */
  clients?: StripeClients;
  /** Grant the access only: keep the member's own subscription, customer and account. */
  accessOnly?: boolean;
};

type LoadedClient = { status: 'missing' } | { status: 'unusable' } | { status: 'ok'; client: Stripe };

async function loadStripeClient(
  supabase: SupabaseClient,
  encryptionKey: string,
  account: StripeAccount
): Promise<LoadedClient> {
  const settingKey = stripeSecretSettingKey(account);
  const { data: setting } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', settingKey)
    .maybeSingle();

  if (!setting?.value) return { status: 'missing' };

  const normalizedKey = encryptionKey.trim();
  if (!normalizedKey) return { status: 'unusable' };

  try {
    const stripeSecret = await decryptSetting(setting.value, normalizedKey);
    return { status: 'ok', client: new Stripe(stripeSecret, { apiVersion: '2025-02-24.acacia' }) };
  } catch (error) {
    console.error(`[stripe] Failed to decrypt ${settingKey}:`, error);
    return { status: 'unusable' };
  }
}

export async function getStripeClientFor(
  supabase: SupabaseClient,
  encryptionKey: string,
  account: StripeAccount
): Promise<Stripe | null> {
  const loaded = await loadStripeClient(supabase, encryptionKey, account);
  return loaded.status === 'ok' ? loaded.client : null;
}

/** FR client, unchanged for callers that only know one account. */
export function getStripeClient(supabase: SupabaseClient, encryptionKey: string): Promise<Stripe | null> {
  return getStripeClientFor(supabase, encryptionKey, 'fr');
}

/**
 * Only the configured accounts: without the AE key this is just FR. A stored key
 * that cannot be decrypted throws, so a config error never reads as "nothing there".
 */
export async function getAllStripeClients(
  supabase: SupabaseClient,
  encryptionKey: string
): Promise<StripeClients> {
  const clients: StripeClients = {};
  for (const account of STRIPE_ACCOUNTS_BY_PREFERENCE) {
    const loaded = await loadStripeClient(supabase, encryptionKey, account);
    if (loaded.status === 'unusable') {
      throw new Error(
        `${stripeSecretSettingKey(account)} cannot be decrypted. SETTINGS_ENCRYPTION_KEY on Supabase must match the key used when saving Stripe in admin. Re-save the Stripe key after aligning keys.`
      );
    }
    if (loaded.status === 'ok') clients[account] = loaded.client;
  }
  return clients;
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

async function dbAccessFor(supabase: SupabaseClient, userId: string): Promise<DbAccess> {
  if (await hasLifetimeAccessInDb(supabase, userId)) return 'lifetime';

  const { data: grants } = await supabase
    .from('subscriptions')
    .select('status, stripe_subscription_id, expires_at')
    .eq('user_id', userId)
    .is('stripe_subscription_id', null)
    .in('status', ['active', 'grace_period']);

  return (grants ?? []).some((row) => isActiveAdminGrant(row)) ? 'admin_grant' : null;
}

/** "Nothing on this account" when the customer or the session does not exist there. */
async function orNothingOnAccount<T>(lookup: Promise<T>, fallback: T): Promise<T> {
  try {
    return await lookup;
  } catch (error) {
    if (isResourceMissing(error)) return fallback;
    throw error;
  }
}

/**
 * Customer ids differ across accounts unless the member was copied with the Stripe
 * data migration, so a stored id unknown here falls back to the email on this account.
 */
async function findSubscriptionOnAccount(
  stripe: Stripe,
  customerId: string | null,
  email?: string | null,
  account: StripeAccount = 'fr'
): Promise<{ customerId: string | null; subscription: Stripe.Subscription | null }> {
  if (customerId) {
    const subscription = await orNothingOnAccount(
      findPremiumSubscription(stripe, customerId).then((found) => ({ found })),
      null
    );
    // On AE a Payment Link makes a new customer each time: a lapsed stored customer must
    // not hide a live subscription bought with her email (it is still only flagged, never linked).
    if (subscription && (subscription.found || account !== 'ae')) {
      return { customerId, subscription: subscription.found };
    }
  }
  if (!email) return { customerId: null, subscription: null };

  const customers = await stripe.customers.list({ email: email.trim().toLowerCase(), limit: 10 });
  for (const customer of customers.data) {
    const subscription = await orNothingOnAccount(findPremiumSubscription(stripe, customer.id), null);
    if (subscription) return { customerId: customer.id, subscription };
  }
  return { customerId: customers.data[0]?.id ?? null, subscription: null };
}

function customerIdOf(ref: string | { id: string } | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id ?? null;
}

/**
 * Recalcule le statut premium sur tous les comptes Stripe configurés : à vie
 * prioritaire, puis abonnement récurrent actif (UAE d'abord), puis accès en base.
 */
export async function reconcileProfileSubscription(
  supabase: SupabaseClient,
  clients: StripeClients,
  userId: string,
  customerId: string | null,
  email?: string | null,
  options: ReconcileOptions = {}
): Promise<{ active: boolean; status: string; plan?: string }> {
  const findings: AccountFindings[] = [];
  const refusedCustomers: Partial<Record<StripeAccount, string | null>> = {};
  let searchedAe = false;
  const lifetimeSessions: Partial<Record<StripeAccount, Stripe.Checkout.Session>> = {};
  const subscriptions: Partial<Record<StripeAccount, Stripe.Subscription>> = {};
  const customers: Partial<Record<StripeAccount, string | null>> = {};
  const accounts = STRIPE_ACCOUNTS_BY_PREFERENCE.filter((account) => clients[account]);

  const { data: profile } = await supabase
    .from('profiles')
    .select('stripe_account, stripe_customer_id')
    .eq('id', userId)
    .maybeSingle();
  const profileAccount = profile?.stripe_account ?? null;
  if (!canReconcileWith(profileAccount, accounts)) {
    throw new Error(`[stripe] cannot reconcile ${userId}: the AE Stripe client is not available`);
  }
  const knownCustomerId = customerId ?? profile?.stripe_customer_id ?? null;
  const sameMember = (objectCustomerId: string | null, metadataUserId: string | null | undefined) =>
    isSameMember({ userId, storedCustomerId: profile?.stripe_customer_id, objectCustomerId, metadataUserId });

  if (knownCustomerId || email) {
    for (const account of accounts) {
      const session = await orNothingOnAccount(
        findLifetimeCheckoutSession(clients[account]!, knownCustomerId, email),
        null
      );
      if (session) lifetimeSessions[account] = session;
      // client_reference_id can be set by anyone through a Payment Link URL: it proves nothing.
      const proven =
        session !== null && sameMember(customerIdOf(session.customer), session.metadata?.supabase_user_id);
      findings.push({
        account,
        hasLifetime: Boolean(session),
        activeSubscriptionId: null,
        lifetimeLink: subscriptionLinkFor(profileAccount, account, proven),
      });
    }

    // An email-only lifetime grants access at most: a live subscription may still be the member's own.
    if (!hasLinkedLifetime(findings)) {
      for (const finding of findings) {
        if (finding.account === 'ae') searchedAe = true;
        const found = await findSubscriptionOnAccount(
          clients[finding.account]!,
          knownCustomerId,
          email,
          finding.account
        );
        customers[finding.account] = found.customerId;
        if (found.subscription) {
          subscriptions[finding.account] = found.subscription;
          finding.activeSubscriptionId = found.subscription.id;
          const proven = sameMember(
            customerIdOf(found.subscription.customer) ?? found.customerId,
            found.subscription.metadata?.supabase_user_id
          );
          finding.subscriptionLink = recurringLinkFor(profileAccount, finding.account, proven);
          if (finding.subscriptionLink === 'refused') {
            refusedCustomers[finding.account] = customerIdOf(found.subscription.customer) ?? found.customerId;
          }
        }
      }
    }
  }

  const dbAccess = hasStripeAccess(findings) ? null : await dbAccessFor(supabase, userId);
  const choice = pickActiveAcrossAccounts(findings, dbAccess);

  const unproven = unprovenLiveSubscription(findings);
  if (unproven || searchedAe) {
    await flagUnprovenSubscription(
      supabase,
      userId,
      unproven
        ? {
            ...unproven,
            customerId: refusedCustomers[unproven.account] ?? null,
            storedCustomerId: profile?.stripe_customer_id ?? null,
          }
        : null,
      options.alert
    );
  }

  if (choice.kind === 'lifetime') {
    const lifetimeSession = lifetimeSessions[choice.account]!;
    const resolvedCustomerId =
      customerId ??
      (typeof lifetimeSession.customer === 'string'
        ? lifetimeSession.customer
        : lifetimeSession.customer?.id ?? null);
    await syncLifetimePurchaseProfile(
      supabase,
      clients[choice.account]!,
      userId,
      resolvedCustomerId,
      lifetimeSession,
      { account: choice.account, accessOnly: choice.accessOnly }
    );
    return { active: true, status: 'active', plan: 'lifetime' };
  }

  if (choice.kind === 'subscription') {
    const subscription = subscriptions[choice.account]!;
    await syncSubscriptionProfile(
      supabase,
      clients[choice.account]!,
      userId,
      subscription.id,
      customers[choice.account] ?? null,
      {
        account: choice.account,
        clients,
        accessOnly: choice.accessOnly === true,
      }
    );
    const status = subscription.status === 'trialing' ? 'trial' : 'active';
    return { active: true, status };
  }

  if (choice.kind === 'restore_lifetime_from_db') {
    await restoreLifetimeFromDb(supabase, userId);
    return { active: true, status: 'active', plan: 'lifetime' };
  }

  if (choice.kind === 'keep_admin_grant') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_status, subscription_plan')
      .eq('id', userId)
      .maybeSingle();
    const status = profile?.subscription_status ?? 'none';
    return {
      active: status === 'active' || status === 'trial',
      status,
      plan: profile?.subscription_plan ?? undefined,
    };
  }

  if (choice.kind === 'pending_support') {
    // No access without proof, but nothing is wiped: a subscription still bills her email.
    await supabase
      .from('profiles')
      .update({
        subscription_status: 'none',
        subscription_expires_at: null,
        subscription_plan: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    return { active: false, status: 'pending_support' };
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
  options?: SyncOptions
) {
  const account = options?.account ?? 'fr';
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
    const clients =
      options?.clients ??
      (options?.encryptionKey
        ? await getAllStripeClients(supabase, options.encryptionKey)
        : { [account]: stripe });
    await reconcileProfileSubscription(
      supabase,
      clients,
      userId,
      resolvedCustomerId,
      profile?.email,
      { alert: unprovenSubscriptionAlerter(supabase, options?.encryptionKey) }
    );
    return;
  }

  const item = subscription.items.data[0];
  const periodEnd = subscription.current_period_end ?? item?.current_period_end ?? null;
  const expiresAt = periodEnd ? new Date(periodEnd * 1000).toISOString() : null;

  const mappedStatus = mapStatus(subscription.status);
  const interval = item?.price?.recurring?.interval;
  const priceMonthly = normalisedMonthlyPrice(
    item?.price?.unit_amount,
    interval,
    item?.price?.recurring?.interval_count
  );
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
    subscription_status: mappedStatus,
    subscription_expires_at: expiresAt,
    subscription_plan: dbProduct?.billing_type ?? (interval === 'year' ? 'annual' : 'monthly'),
    updated_at: new Date().toISOString(),
  };

  if (!options?.accessOnly) {
    Object.assign(payload, { stripe_subscription_id: subscription.id, ...stripeAccountPatch(account) });
    if (customerId) {
      payload.stripe_customer_id = customerId;
    } else if (typeof subscription.customer === 'string') {
      payload.stripe_customer_id = subscription.customer;
    }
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
      ...(priceMonthly != null ? { price_monthly: priceMonthly } : {}),
    },
    { onConflict: 'user_id,product_id' }
  );
  if (subError) {
    console.error('[stripe] subscriptions upsert failed:', subError.message);
  }

  // A member moved to another subscription (or account) keeps one active web row.
  const { error: staleError } = await supabase
    .from('subscriptions')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('platform', 'web')
    .eq('status', 'active')
    .neq('stripe_subscription_id', subscription.id);
  if (staleError) {
    console.error('[stripe] stale subscriptions cleanup failed:', staleError.message);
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
  options?: SyncOptions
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
    subscription_status: 'active',
    subscription_expires_at: null,
    subscription_plan: subscriptionPlan,
    updated_at: new Date().toISOString(),
  };
  if (!options?.accessOnly) {
    Object.assign(payload, { stripe_subscription_id: null, ...stripeAccountPatch(options?.account ?? 'fr') });
    if (customerId) payload.stripe_customer_id = customerId;
  }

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
    (sub: Stripe.Subscription) => sub.status === 'active' || sub.status === 'trialing'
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
    const sessions = await orNothingOnAccount(
      stripe.checkout.sessions.list({ customer: id, limit: 100, status: 'complete' }),
      { data: [] as Stripe.Checkout.Session[] }
    );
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
  options?: SyncOptions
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
    await syncLifetimePurchaseProfile(supabase, stripe, userId, customerId, session, options);
    return { active: true, status: 'active', plan: 'lifetime' };
  }

  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;

  if (!subscriptionId) {
    return { active: false, status: 'none', error: 'No subscription on session' };
  }

  await syncSubscriptionProfile(supabase, stripe, userId, subscriptionId, customerId, options);

  return { active: true, status: 'active' };
}

export type SupabaseAdmin = ReturnType<typeof createClient>;
