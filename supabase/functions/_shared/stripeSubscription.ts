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
  emailMatchMayLink,
  hasLinkedLifetime,
  hasStripeAccess,
  isActiveAdminGrant,
  isLiveSubscriptionStatus,
  isSameMember,
  isResourceMissing,
  normalisedMonthlyPrice,
  pickActiveAcrossAccounts,
  type ReconcileCandidate,
  STRIPE_ACCOUNTS_BY_PREFERENCE,
  type StripeAccount,
  stripeAccountPatch,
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

/** Stripe's email filter is case-sensitive; search is not, but may lag a new customer by a minute. */
async function customerIdsByEmail(stripe: Stripe, email: string, caseInsensitive = false): Promise<string[]> {
  const customers = await stripe.customers.list({ email: email.trim().toLowerCase(), limit: 10 });
  const ids = customers.data.map((customer: Stripe.Customer) => customer.id);
  if (caseInsensitive) {
    const quoted = email.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const found = await stripe.customers.search({ query: `email:'${quoted}'`, limit: 10 });
    for (const customer of found.data) if (!ids.includes(customer.id)) ids.push(customer.id);
  }
  return ids;
}

/**
 * Customer ids differ across accounts unless the member was copied with the Stripe
 * data migration, so a stored id unknown here falls back to the email on this account.
 * On AE a copied customer without a live sub also falls back: a re-subscription via the
 * Payment Link creates a new customer.
 */
async function findSubscriptionOnAccount(
  stripe: Stripe,
  account: StripeAccount,
  customerId: string | null,
  fallbackCustomerIds: () => Promise<string[]>
): Promise<{ customerId: string | null; subscription: Stripe.Subscription | null }> {
  if (customerId) {
    const subscription = await orNothingOnAccount(
      findPremiumSubscription(stripe, customerId).then((found) => ({ found })),
      null
    );
    if (subscription && (subscription.found || account === 'fr')) {
      return { customerId, subscription: subscription.found };
    }
  }
  const customerIds = await fallbackCustomerIds();
  for (const id of customerIds) {
    const subscription = await orNothingOnAccount(findPremiumSubscription(stripe, id), null);
    if (subscription) return { customerId: id, subscription };
  }
  return { customerId: customerIds[0] ?? null, subscription: null };
}

function customerIdOf(ref: string | { id: string } | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id ?? null;
}

/** Every subscription that may still bill the member, on every account, by stored customer, candidate and email. */
async function liveSubscriptionIds(
  clients: StripeClients,
  accounts: StripeAccount[],
  customerId: string | null,
  email: string | null | undefined,
  candidate: ReconcileCandidate | undefined
): Promise<string[]> {
  const live: string[] = [];
  for (const account of accounts) {
    const stripe = clients[account]!;
    const customerIds = new Set(customerId ? [customerId] : []);
    if (candidate?.account === account) customerIds.add(candidate.customerId);
    if (email) (await customerIdsByEmail(stripe, email, true)).forEach((id) => customerIds.add(id));
    for (const id of customerIds) {
      const subs = await orNothingOnAccount(
        stripe.subscriptions.list({ customer: id, status: 'all', limit: 20 }),
        { data: [] as Stripe.Subscription[] }
      );
      live.push(...subs.data.filter((sub) => isLiveSubscriptionStatus(sub.status)).map((sub) => sub.id));
    }
  }
  return live;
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
  options: { candidate?: ReconcileCandidate; encryptionKey?: string } = {}
): Promise<{ active: boolean; status: string; plan?: string }> {
  const { candidate } = options;
  const findings: AccountFindings[] = [];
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
  let live: string[] | undefined;
  /** Rule 2: without proof, a UAE object links only a member with no other live subscription anywhere. */
  const linkable = async (account: StripeAccount, proven: boolean, candidateSubscriptionId: string | null) => {
    if (proven || account !== 'ae') return true;
    live ??= await liveSubscriptionIds(clients, accounts, knownCustomerId, email, candidate);
    const allowed = emailMatchMayLink(live, candidateSubscriptionId);
    if (!allowed) {
      console.log('[stripe] email-matched UAE object ignored: the member has a live subscription', {
        userId,
        candidateSubscriptionId,
        live,
      });
    }
    return allowed;
  };
  const emailLookups: Partial<Record<StripeAccount, Promise<string[]>>> = {};
  /** The candidate (read-only) and the customers with her email; AE also matches the email case-insensitively. */
  const customersByEmail = (account: StripeAccount) =>
    (emailLookups[account] ??= (async () => {
      const ids = candidate?.account === account ? [candidate.customerId] : [];
      const byEmail = email ? await customerIdsByEmail(clients[account]!, email, account === 'ae') : [];
      return [...new Set([...ids, ...byEmail])];
    })());
  /** A new purchase is announced once it is the object reconcile links. */
  const notifyFor = (account: StripeAccount, objectCustomerId: string | null): SyncOptions =>
    candidate?.notifyAdmin && candidate.account === account && candidate.customerId === objectCustomerId
      ? { notifyAdmin: true, encryptionKey: options.encryptionKey }
      : {};

  if (knownCustomerId || email || candidate) {
    for (const account of accounts) {
      const session = await orNothingOnAccount(
        findLifetimeCheckoutSession(clients[account]!, [
          ...(knownCustomerId ? [knownCustomerId] : []),
          ...(await customersByEmail(account)),
        ]),
        null
      );
      if (session) lifetimeSessions[account] = session;
      // client_reference_id can be set by anyone through a Payment Link URL: it proves nothing.
      findings.push({
        account,
        hasLifetime: Boolean(session),
        activeSubscriptionId: null,
        lifetimeLink: session
          ? subscriptionLinkFor(
              profileAccount,
              account,
              await linkable(account, sameMember(customerIdOf(session.customer), session.metadata?.supabase_user_id), null)
            )
          : undefined,
      });
    }

    if (!hasLinkedLifetime(findings)) {
      for (const finding of findings) {
        const found = await findSubscriptionOnAccount(clients[finding.account]!, finding.account, knownCustomerId, () =>
          customersByEmail(finding.account)
        );
        customers[finding.account] = found.customerId;
        if (found.subscription) {
          subscriptions[finding.account] = found.subscription;
          finding.activeSubscriptionId = found.subscription.id;
          const proven = sameMember(
            customerIdOf(found.subscription.customer) ?? found.customerId,
            found.subscription.metadata?.supabase_user_id
          );
          finding.subscriptionLink = subscriptionLinkFor(
            profileAccount,
            finding.account,
            await linkable(finding.account, proven, found.subscription.id)
          );
        }
      }
    }
  }

  const dbAccess = hasStripeAccess(findings) ? null : await dbAccessFor(supabase, userId);
  const choice = pickActiveAcrossAccounts(findings, dbAccess);

  if (choice.kind === 'lifetime') {
    const lifetimeSession = lifetimeSessions[choice.account]!;
    // A UAE purchase keeps its own customer: the stored one may not exist on that account.
    const sessionCustomerId = customerIdOf(lifetimeSession.customer);
    const resolvedCustomerId =
      choice.account === 'ae' ? sessionCustomerId ?? customerId : customerId ?? sessionCustomerId;
    await syncLifetimePurchaseProfile(
      supabase,
      clients[choice.account]!,
      userId,
      resolvedCustomerId,
      lifetimeSession,
      { account: choice.account, accessOnly: choice.accessOnly, ...notifyFor(choice.account, sessionCustomerId) }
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
        ...notifyFor(choice.account, customerIdOf(subscription.customer) ?? customers[choice.account] ?? null),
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
      profile?.email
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
  customerIds: string[]
): Promise<Stripe.Checkout.Session | null> {
  const candidates: Stripe.Checkout.Session[] = [];

  for (const id of new Set(customerIds)) {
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

  // On AE only our own metadata proves the member: anything else is left to reconcile and rule 2.
  if (options?.account === 'ae' && session.metadata?.supabase_user_id !== userId) {
    return { active: false, status: 'none' };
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
