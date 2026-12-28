// Pure module: no Deno or remote imports, so Vitest can load it under Node.

export type StripeAccount = 'fr' | 'ae';

export type SubscriptionEventType =
  | 'checkout.session.completed'
  | 'customer.subscription.created'
  | 'customer.subscription.updated'
  | 'customer.subscription.deleted'
  | 'invoice.payment_failed';

export type GuardDecision = 'apply' | 'apply_and_switch_to_ae' | 'ignore';

export type GuardProfile = {
  stripe_account: StripeAccount | string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
};

export type GuardInput = {
  eventAccount: StripeAccount;
  eventType: SubscriptionEventType;
  eventSubId: string | null;
  eventSubStatus: string | null;
  profile: GuardProfile | null;
  /** How the event found the member; an email typed at checkout proves nothing. */
  identifiedBy?: 'metadata' | 'customer' | 'email';
};

const ACTIVATING_EVENTS: SubscriptionEventType[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
];

export function asStripeAccount(value: unknown): StripeAccount {
  return value === 'ae' ? 'ae' : 'fr';
}

function isActiveStripeStatus(status: string | null): boolean {
  return status === 'active' || status === 'trialing';
}

function isActiveProfileStatus(status: string | null): boolean {
  return status === 'active' || status === 'trial';
}

/**
 * Migration is one-way FR -> AE: an FR event never touches an AE member, and an
 * AE event only takes over an FR member when it carries a live subscription.
 */
export function decideSubscriptionEvent(input: GuardInput): GuardDecision {
  const profileAccount = asStripeAccount(input.profile?.stripe_account);
  const profileSubId = input.profile?.stripe_subscription_id ?? null;
  const profileStatus = input.profile?.subscription_status ?? null;

  if (input.eventAccount === 'fr' && profileAccount === 'ae') return 'ignore';

  if (input.eventAccount === 'ae' && profileAccount === 'fr') {
    if (input.identifiedBy === 'email' && isActiveProfileStatus(profileStatus)) return 'ignore';
    return ACTIVATING_EVENTS.includes(input.eventType) && isActiveStripeStatus(input.eventSubStatus)
      ? 'apply_and_switch_to_ae'
      : 'ignore';
  }

  const otherSubscription =
    profileSubId !== null && input.eventSubId !== null && profileSubId !== input.eventSubId;

  if (
    otherSubscription &&
    (input.eventType === 'customer.subscription.deleted' || input.eventType === 'invoice.payment_failed')
  ) {
    return 'ignore';
  }

  if (
    otherSubscription &&
    (input.eventType === 'customer.subscription.created' ||
      input.eventType === 'customer.subscription.updated') &&
    isActiveProfileStatus(profileStatus) &&
    !isActiveStripeStatus(input.eventSubStatus)
  ) {
    return 'ignore';
  }

  return 'apply';
}

type SubscriptionRef = string | { id: string } | null | undefined;

export type InvoiceLike = {
  subscription?: SubscriptionRef;
  parent?: { subscription_details?: { subscription?: SubscriptionRef } | null } | null;
};

function refId(ref: SubscriptionRef): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id ?? null;
}

/** Handles both the classic `invoice.subscription` and the newer `parent` API shapes. */
export function invoiceSubscriptionId(invoice: InvoiceLike): string | null {
  return refId(invoice.subscription) ?? refId(invoice.parent?.subscription_details?.subscription);
}

/** AE first: during the migration overlap the UAE subscription is the one that renews. */
export const STRIPE_ACCOUNTS_BY_PREFERENCE: StripeAccount[] = ['ae', 'fr'];

export function stripeSecretSettingKey(account: StripeAccount): string {
  return account === 'ae' ? 'stripe_secret_key_ae' : 'stripe_secret_key';
}

export function portalAccountFor(profile: { stripe_account?: string | null } | null): StripeAccount {
  return asStripeAccount(profile?.stripe_account);
}

export function configuredAccounts(clients: Partial<Record<StripeAccount, unknown>>): StripeAccount[] {
  return STRIPE_ACCOUNTS_BY_PREFERENCE.filter((account) => clients[account]);
}

/** Without the client of the account that bills the member, "nothing found" is not proof of nothing. */
export function canReconcileWith(profileAccount: unknown, configured: StripeAccount[]): boolean {
  return asStripeAccount(profileAccount) !== 'ae' || configured.includes('ae');
}

/** The member's own account, or null: never fall back to the other account. */
export function syncAccountFor(profileAccount: unknown, configured: StripeAccount[]): StripeAccount | null {
  const own = asStripeAccount(profileAccount);
  return configured.includes(own) ? own : null;
}

/** An AE member keeps access from a leftover FR subscription but is never linked back to it. */
export function subscriptionLinkFor(
  profileAccount: unknown,
  subscriptionAccount: StripeAccount
): 'link' | 'access_only' {
  return asStripeAccount(profileAccount) === 'ae' && subscriptionAccount === 'fr' ? 'access_only' : 'link';
}

/** Migration is one-way: the column is only ever written to move a member to AE. */
export function stripeAccountPatch(account: StripeAccount): { stripe_account?: 'ae' } {
  return account === 'ae' ? { stripe_account: 'ae' } : {};
}

export type AccountFindings = {
  account: StripeAccount;
  hasLifetime: boolean;
  activeSubscriptionId: string | null;
};

export type DbAccess = 'lifetime' | 'admin_grant' | null;

export type ReconcileChoice =
  | { kind: 'lifetime'; account: StripeAccount }
  | { kind: 'subscription'; account: StripeAccount; subscriptionId: string }
  | { kind: 'restore_lifetime_from_db' }
  | { kind: 'keep_admin_grant' }
  | { kind: 'wipe' };

function byPreference(findings: AccountFindings[]): AccountFindings[] {
  return [...findings].sort(
    (a, b) =>
      STRIPE_ACCOUNTS_BY_PREFERENCE.indexOf(a.account) - STRIPE_ACCOUNTS_BY_PREFERENCE.indexOf(b.account)
  );
}

export function hasStripeAccess(findings: AccountFindings[]): boolean {
  return findings.some((f) => f.hasLifetime || f.activeSubscriptionId);
}

/** Lifetime first, then a live subscription, then what the database grants; wipe last. */
export function pickActiveAcrossAccounts(findings: AccountFindings[], dbAccess: DbAccess): ReconcileChoice {
  const ordered = byPreference(findings);

  const lifetime = ordered.find((f) => f.hasLifetime);
  if (lifetime) return { kind: 'lifetime', account: lifetime.account };

  const subscribed = ordered.find((f) => f.activeSubscriptionId);
  if (subscribed?.activeSubscriptionId) {
    return { kind: 'subscription', account: subscribed.account, subscriptionId: subscribed.activeSubscriptionId };
  }

  if (dbAccess === 'lifetime') return { kind: 'restore_lifetime_from_db' };
  if (dbAccess === 'admin_grant') return { kind: 'keep_admin_grant' };
  return { kind: 'wipe' };
}

const MONTHS_PER_INTERVAL: Record<string, number> = {
  day: 12 / 365,
  week: 12 / 52,
  month: 1,
  year: 12,
};

export function normalisedMonthlyPrice(
  unitAmount: number | null | undefined,
  interval: string | null | undefined,
  intervalCount: number | null | undefined
): number | null {
  if (unitAmount == null) return null;
  const months = (MONTHS_PER_INTERVAL[interval ?? 'month'] ?? 1) * (intervalCount || 1);
  return Math.round(unitAmount / months) / 100;
}

/** Returns the customer id to write, or null to leave the stored one alone. */
export function nextCustomerId(existing: string | null | undefined, incoming: string | null | undefined): string | null {
  if (!incoming) return null;
  if (existing && existing !== incoming) return null;
  return incoming;
}

export function isResourceMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; raw?: { code?: unknown } };
  return e.code === 'resource_missing' || e.raw?.code === 'resource_missing';
}

export type GrantRow = {
  status: string | null;
  stripe_subscription_id: string | null;
  expires_at: string | null;
};

/** Access granted by an admin in the saas (no Stripe subscription, fixed end date). */
export function isActiveAdminGrant(row: GrantRow, now: Date = new Date()): boolean {
  if (row.stripe_subscription_id) return false;
  if (row.status !== 'active' && row.status !== 'grace_period') return false;
  if (!row.expires_at) return false;
  return new Date(row.expires_at).getTime() > now.getTime();
}

/** A completed checkout gives a live subscription; anything else is not yet active. */
export function checkoutEventStatus(session: {
  status?: string | null;
  payment_status?: string | null;
}): 'active' | 'incomplete' {
  const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
  return session.status === 'complete' && paid ? 'active' : 'incomplete';
}

export type SecretCandidate = { account: StripeAccount; secret: string | null | undefined };

/** The secret that verifies the signature tells which Stripe account sent the event. */
export async function verifyWithEitherSecret<E>(
  verify: (secret: string) => Promise<E>,
  candidates: SecretCandidate[]
): Promise<{ event: E; account: StripeAccount }> {
  let lastError: unknown = new Error('No webhook secret configured');
  for (const { account, secret } of candidates) {
    if (!secret?.trim()) continue;
    try {
      return { event: await verify(secret.trim()), account };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
