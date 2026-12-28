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

  // Only a brand-new member may be found by email on AE: anyone else needs the same customer or metadata.
  if (input.eventAccount === 'ae' && input.identifiedBy === 'email' && hasSomethingToProtect(input.profile)) {
    return 'ignore';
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
 * An AE member keeps access from a leftover FR subscription but is never linked back to it,
 * and an AE object without proof it is the same member only grants access.
 */
export function subscriptionLinkFor(
  profileAccount: unknown,
  subscriptionAccount: StripeAccount,
  provenSameMember = true
): StripeLink {
  if (asStripeAccount(profileAccount) === 'ae' && subscriptionAccount === 'fr') return 'access_only';
  if (subscriptionAccount === 'ae' && !provenSameMember) return 'access_only';
  return 'link';
}

/**
 * A live UAE subscription without proof is refused, not access-only: access with no
 * stored trace of the subscription leaves a bill that neither the portal nor a revoke can stop.
 */
export function recurringLinkFor(
  profileAccount: unknown,
  subscriptionAccount: StripeAccount,
  provenSameMember: boolean
): StripeLink {
  if (subscriptionAccount === 'ae' && !provenSameMember) return 'refused';
  return subscriptionLinkFor(profileAccount, subscriptionAccount, provenSameMember);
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
  | { kind: 'pending_support'; account: StripeAccount; subscriptionId: string }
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

export function hasStripeAccess(findings: AccountFindings[]): boolean {
  return findings.some((f) => f.hasLifetime || grantingSubscriptionId(f));
}

export function hasLinkedLifetime(findings: AccountFindings[]): boolean {
  return findings.some((f) => f.hasLifetime && f.lifetimeLink !== 'access_only');
}

/**
 * Linked findings first (lifetime, then a live subscription), then access-only ones,
 * then what the database grants; wipe last. A refused subscription grants nothing.
 */
export function pickActiveAcrossAccounts(findings: AccountFindings[], dbAccess: DbAccess): ReconcileChoice {
  const ordered = byPreference(findings);

  for (const linked of [true, false]) {
    const extra = linked ? {} : { accessOnly: true as const };
    const lifetime = ordered.find((f) => f.hasLifetime && (f.lifetimeLink !== 'access_only') === linked);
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
  const unproven = unprovenLiveSubscription(findings);
  if (unproven) return { kind: 'pending_support', ...unproven };
  return { kind: 'wipe' };
}

/** A live subscription found by email only: it may be hers and it bills, so support must look at it. */
export function unprovenLiveSubscription(
  findings: AccountFindings[]
): { account: StripeAccount; subscriptionId: string } | null {
  const refused = byPreference(findings).find((f) => f.subscriptionLink === 'refused' && f.activeSubscriptionId);
  return refused?.activeSubscriptionId ? { account: refused.account, subscriptionId: refused.activeSubscriptionId } : null;
}

export type PendingSubscriptionState = { pending_ae_subscription_id?: string | null };

export type PendingSubscriptionPatch = {
  pending_ae_subscription_id: string | null;
  pending_ae_customer_id: string | null;
};

/**
 * The unproven subscription is kept apart from the billing columns so support and the
 * saas can find it; the admin is alerted once per subscription, not on every sync.
 */
export function pendingSubscriptionUpdate(
  stored: PendingSubscriptionState | null,
  found: { subscriptionId: string; customerId: string | null } | null
): { patch: PendingSubscriptionPatch; alert: boolean } | null {
  const storedId = stored?.pending_ae_subscription_id ?? null;
  if (found) {
    if (storedId === found.subscriptionId) return null;
    return {
      patch: { pending_ae_subscription_id: found.subscriptionId, pending_ae_customer_id: found.customerId },
      alert: true,
    };
  }
  if (!storedId) return null;
  return { patch: { pending_ae_subscription_id: null, pending_ae_customer_id: null }, alert: false };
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
