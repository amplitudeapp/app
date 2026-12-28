// Pure module: no Deno or remote imports, so Vitest can load it under Node.

export type StripeAccount = 'fr' | 'ae';

export type SubscriptionEventType =
  | 'checkout.session.completed'
  | 'customer.subscription.created'
  | 'customer.subscription.updated'
  | 'customer.subscription.deleted'
  | 'invoice.payment_failed';

/** 'reconcile': only a reconcile across both accounts can tell whether the member has a live subscription. */
export type GuardDecision = 'apply' | 'apply_and_switch_to_ae' | 'ignore' | 'reconcile';

export type GuardProfile = {
  stripe_account: StripeAccount | string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  stripe_customer_id?: string | null;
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

/** A stored subscription that may still bill: active, trial, or past_due/unpaid (stored as 'expired'). */
function showsLiveSubscription(profile: GuardProfile | null): boolean {
  return Boolean(profile?.stripe_subscription_id) && ['active', 'trial', 'expired'].includes(profile?.subscription_status ?? '');
}

/** A profile that already has a Stripe customer, a subscription or access has something an email must not take over. */
function hasSomethingToProtect(profile: GuardProfile | null): boolean {
  return Boolean(
    profile?.stripe_customer_id || profile?.stripe_subscription_id || isActiveProfileStatus(profile?.subscription_status ?? null)
  );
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

  // An email match on AE links only a member with no live subscription: the profile shows some, reconcile checks the rest.
  if (input.eventAccount === 'ae' && input.identifiedBy === 'email') {
    if (showsLiveSubscription(input.profile)) return 'ignore';
    if (hasSomethingToProtect(input.profile)) return 'reconcile';
  }

  if (input.eventAccount === 'ae' && profileAccount === 'fr') {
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

export type StripeLink = 'link' | 'access_only' | 'refused';

export type SameMemberInput = {
  userId: string;
  storedCustomerId: string | null | undefined;
  objectCustomerId: string | null | undefined;
  metadataUserId: string | null | undefined;
};

/** The UAE customer copy keeps the same cus_ id; otherwise only our own metadata proves who it is. */
export function isSameMember(input: SameMemberInput): boolean {
  if (input.metadataUserId && input.metadataUserId === input.userId) return true;
  return Boolean(input.storedCustomerId && input.storedCustomerId === input.objectCustomerId);
}

/**
 * An AE member keeps access from a leftover FR subscription but is never linked back to it;
 * a UAE object that may not be linked is refused and grants nothing.
 */
export function subscriptionLinkFor(
  profileAccount: unknown,
  subscriptionAccount: StripeAccount,
  linkable = true
): StripeLink {
  if (asStripeAccount(profileAccount) === 'ae' && subscriptionAccount === 'fr') return 'access_only';
  if (subscriptionAccount === 'ae' && !linkable) return 'refused';
  return 'link';
}

const LIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due', 'unpaid'];

/** A subscription in one of these states may still bill the member. */
export function isLiveSubscriptionStatus(status: string | null | undefined): boolean {
  return LIVE_SUBSCRIPTION_STATUSES.includes(status ?? '');
}

/** An email-matched UAE object links a member only if no other live subscription exists on any account. */
export function emailMatchMayLink(liveSubscriptionIds: string[], candidateSubscriptionId: string | null): boolean {
  return liveSubscriptionIds.every((id) => id === candidateSubscriptionId);
}

/** Migration is one-way: the column is only ever written to move a member to AE. */
export function stripeAccountPatch(account: StripeAccount): { stripe_account?: 'ae' } {
  return account === 'ae' ? { stripe_account: 'ae' } : {};
}

export type AccountFindings = {
  account: StripeAccount;
  hasLifetime: boolean;
  activeSubscriptionId: string | null;
  lifetimeLink?: StripeLink;
  subscriptionLink?: StripeLink;
};

export type DbAccess = 'lifetime' | 'admin_grant' | null;

export type ReconcileChoice =
  | { kind: 'lifetime'; account: StripeAccount; accessOnly?: true }
  | { kind: 'subscription'; account: StripeAccount; subscriptionId: string; accessOnly?: true }
  | { kind: 'restore_lifetime_from_db' }
  | { kind: 'keep_admin_grant' }
  | { kind: 'wipe' };

function byPreference(findings: AccountFindings[]): AccountFindings[] {
  return [...findings].sort(
    (a, b) =>
      STRIPE_ACCOUNTS_BY_PREFERENCE.indexOf(a.account) - STRIPE_ACCOUNTS_BY_PREFERENCE.indexOf(b.account)
  );
}

function grantingSubscriptionId(finding: AccountFindings): string | null {
  return finding.subscriptionLink === 'refused' ? null : finding.activeSubscriptionId;
}

function grantsLifetime(finding: AccountFindings): boolean {
  return finding.hasLifetime && finding.lifetimeLink !== 'refused';
}

export function hasStripeAccess(findings: AccountFindings[]): boolean {
  return findings.some((f) => grantsLifetime(f) || grantingSubscriptionId(f));
}

export function hasLinkedLifetime(findings: AccountFindings[]): boolean {
  return findings.some((f) => grantsLifetime(f) && f.lifetimeLink !== 'access_only');
}

/**
 * Linked findings first (lifetime, then a live subscription), then access-only ones,
 * then what the database grants; wipe last. A refused finding grants nothing.
 */
export function pickActiveAcrossAccounts(findings: AccountFindings[], dbAccess: DbAccess): ReconcileChoice {
  const ordered = byPreference(findings);

  for (const linked of [true, false]) {
    const extra = linked ? {} : { accessOnly: true as const };
    const lifetime = ordered.find((f) => grantsLifetime(f) && (f.lifetimeLink !== 'access_only') === linked);
    if (lifetime) return { kind: 'lifetime', account: lifetime.account, ...extra };

    const subscribed = ordered.find(
      (f) => grantingSubscriptionId(f) && (f.subscriptionLink !== 'access_only') === linked
    );
    const subscriptionId = subscribed && grantingSubscriptionId(subscribed);
    if (subscribed && subscriptionId) {
      return {
        kind: 'subscription',
        account: subscribed.account,
        subscriptionId,
        ...extra,
      };
    }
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
