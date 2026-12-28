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
