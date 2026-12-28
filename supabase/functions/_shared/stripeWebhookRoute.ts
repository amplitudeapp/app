// Pure module: no Deno or remote imports, so Vitest can load it under Node.
import {
  checkoutEventStatus,
  decideSubscriptionEvent,
  type GuardDecision,
  type GuardInput,
  type GuardProfile,
  invoiceSubscriptionId,
  type InvoiceLike,
  type ReconcileCandidate,
  type StripeAccount,
  type SubscriptionEventType,
} from './stripeAccountGuard.ts';

export type WebhookProfile = GuardProfile & { id: string; email: string | null };

type Ref = string | { id: string } | null | undefined;
type Metadata = Record<string, string> | null | undefined;

export type CheckoutSessionLike = {
  id: string;
  mode?: string | null;
  status?: string | null;
  payment_status?: string | null;
  customer?: Ref;
  subscription?: Ref;
  metadata?: Metadata;
  client_reference_id?: string | null;
};

type SubscriptionLike = { id: string; status: string; customer?: Ref; metadata?: Metadata };
type InvoiceEventLike = InvoiceLike & { customer?: Ref };

export type EventLike = { id: string; type: string; data: { object: unknown } };

export type WebhookLookups = {
  profileById(userId: string): Promise<WebhookProfile | null>;
  profileByCustomer(customerId: string): Promise<WebhookProfile | null>;
  checkoutEmail(session: CheckoutSessionLike): Promise<string | null>;
  customerEmail(customerId: string): Promise<string | null>;
  /** Finds or creates the member for an email seen on Stripe; never stores a customer id. */
  userIdFromEmail(email: string): Promise<string | null>;
};

export type IgnoredLog = {
  eventId: string;
  type: string;
  eventAccount: StripeAccount;
  profileAccount: string | null;
  userId: string | null;
  eventSubId: string | null;
  profileSubId: string | null;
};

export type WebhookRoute =
  | { kind: 'none'; reason?: Record<string, unknown> }
  | { kind: 'ignore'; log: IgnoredLog }
  | {
      kind: 'sync_subscription';
      userId: string;
      subscriptionId: string;
      customerId: string | null;
      account: StripeAccount;
      notifyAdmin: boolean;
    }
  | { kind: 'sync_lifetime'; userId: string; customerId: string | null; account: StripeAccount; session: CheckoutSessionLike }
  /** customerId is null for an email match: reconcile writes the candidate only once it links her. */
  | { kind: 'reconcile'; userId: string; customerId: string | null; email: string | null; candidate?: ReconcileCandidate };

function refId(ref: Ref): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id ?? null;
}

function ignored(
  event: EventLike,
  eventAccount: StripeAccount,
  eventSubId: string | null,
  profile: WebhookProfile | null
): WebhookRoute {
  return {
    kind: 'ignore',
    log: {
      eventId: event.id,
      type: event.type,
      eventAccount,
      profileAccount: profile?.stripe_account ?? null,
      userId: profile?.id ?? null,
      eventSubId,
      profileSubId: profile?.stripe_subscription_id ?? null,
    },
  };
}

/** An email match whose stored customer is the event's customer is the same member. */
function provenBy(
  identifiedBy: GuardInput['identifiedBy'],
  profile: WebhookProfile | null,
  customerId: string | null
): GuardInput['identifiedBy'] {
  if (identifiedBy !== 'email') return identifiedBy;
  return customerId && profile?.stripe_customer_id === customerId ? 'customer' : 'email';
}

/**
 * Anyone can put client_reference_id on a Payment Link URL, so on AE it weighs no more
 * than an email; FR keeps today's behaviour.
 */
function checkoutClaim(
  metadataUserId: string | null,
  userId: string | null,
  eventAccount: StripeAccount
): GuardInput['identifiedBy'] {
  if (metadataUserId) return 'metadata';
  if (userId && eventAccount === 'fr') return 'metadata';
  return 'email';
}

function decide(
  event: EventLike,
  eventAccount: StripeAccount,
  eventSubId: string | null,
  eventSubStatus: string | null,
  profile: WebhookProfile | null,
  identifiedBy: GuardInput['identifiedBy']
): GuardDecision {
  return decideSubscriptionEvent({
    eventAccount,
    eventType: event.type as SubscriptionEventType,
    eventSubId,
    eventSubStatus,
    profile,
    identifiedBy,
  });
}

function isIgnored(...args: Parameters<typeof decide>): boolean {
  return decide(...args) === 'ignore';
}

/**
 * Rule 2: an email match the profile cannot settle is left to reconcile, with no customer to write.
 * Only a real email match hands over the event's customer; a client_reference_id proves nothing.
 */
function reconcileByEmail(
  userId: string,
  email: string | null,
  profile: WebhookProfile | null,
  account: StripeAccount,
  customerId: string | null,
  notifyAdmin: boolean
): WebhookRoute {
  const route = { kind: 'reconcile' as const, userId, customerId: null, email: email ?? profile?.email ?? null };
  return email && customerId ? { ...route, candidate: { account, customerId, notifyAdmin } } : route;
}

/** Which member an event is about, what the guard decides, and what to write. */
export async function routeStripeEvent(
  event: EventLike,
  eventAccount: StripeAccount,
  lookups: WebhookLookups
): Promise<WebhookRoute> {
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as CheckoutSessionLike;
    const metadataUserId = session.metadata?.supabase_user_id ?? null;
    const subscriptionId = refId(session.subscription);
    const customerId = refId(session.customer);
    let userId = metadataUserId ?? session.client_reference_id ?? null;
    let claimedBy = checkoutClaim(metadataUserId, userId, eventAccount);
    let checkoutEmail: string | null = null;

    if (!userId) {
      checkoutEmail = await lookups.checkoutEmail(session);
      if (checkoutEmail) userId = await lookups.userIdFromEmail(checkoutEmail);
      claimedBy = 'email';
    }

    if (userId) {
      const profile = await lookups.profileById(userId);
      const identifiedBy = provenBy(claimedBy, profile, customerId);
      const decision = decide(event, eventAccount, subscriptionId, checkoutEventStatus(session), profile, identifiedBy);
      if (decision === 'ignore') return ignored(event, eventAccount, subscriptionId, profile);
      if (decision === 'reconcile') return reconcileByEmail(userId, checkoutEmail, profile, eventAccount, customerId, true);
      if (subscriptionId) {
        return { kind: 'sync_subscription', userId, subscriptionId, customerId, account: eventAccount, notifyAdmin: true };
      }
      if (session.mode === 'payment' && session.payment_status === 'paid') {
        return { kind: 'sync_lifetime', userId, customerId, account: eventAccount, session };
      }
    }

    return {
      kind: 'none',
      reason: {
        message: 'checkout.session.completed could not sync profile',
        userId,
        subscriptionId,
        mode: session.mode,
        paymentStatus: session.payment_status,
        hasEmail: Boolean(checkoutEmail),
        customerId,
        sessionId: session.id,
        eventAccount,
      },
    };
  }

  if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
    const subscription = event.data.object as SubscriptionLike;
    const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
    let userId = subscription.metadata?.supabase_user_id ?? null;
    let identifiedBy: GuardInput['identifiedBy'] = userId ? 'metadata' : undefined;
    let profile: WebhookProfile | null = null;
    let email: string | null = null;

    if (!userId && customerId) {
      profile = await lookups.profileByCustomer(customerId);
      userId = profile?.id ?? null;
      if (userId) identifiedBy = 'customer';
    }

    if (!userId && customerId) {
      email = await lookups.customerEmail(customerId);
      if (email) {
        userId = await lookups.userIdFromEmail(email);
        identifiedBy = 'email';
      }
    }

    if (!userId) return { kind: 'none' };
    profile ??= await lookups.profileById(userId);
    identifiedBy = provenBy(identifiedBy, profile, customerId);
    const decision = decide(event, eventAccount, subscription.id, subscription.status, profile, identifiedBy);
    if (decision === 'ignore') return ignored(event, eventAccount, subscription.id, profile);
    if (decision === 'reconcile') {
      return reconcileByEmail(userId, email, profile, eventAccount, customerId, event.type === 'customer.subscription.created');
    }
    return {
      kind: 'sync_subscription',
      userId,
      subscriptionId: subscription.id,
      customerId,
      account: eventAccount,
      notifyAdmin: event.type === 'customer.subscription.created',
    };
  }

  if (event.type === 'customer.subscription.deleted') {
    const subscription = event.data.object as SubscriptionLike;
    const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
    const userId = subscription.metadata?.supabase_user_id ?? null;
    const profile = userId
      ? await lookups.profileById(userId)
      : customerId
        ? await lookups.profileByCustomer(customerId)
        : null;

    if (!profile) return { kind: 'none' };
    if (isIgnored(event, eventAccount, subscription.id, subscription.status, profile, userId ? 'metadata' : 'customer')) {
      return ignored(event, eventAccount, subscription.id, profile);
    }
    return { kind: 'reconcile', userId: profile.id, customerId, email: profile.email };
  }

  if (event.type === 'invoice.payment_failed') {
    const invoice = event.data.object as InvoiceEventLike;
    const customerId = refId(invoice.customer);
    if (!customerId) return { kind: 'none' };
    const profile = await lookups.profileByCustomer(customerId);
    if (!profile) return { kind: 'none' };
    const subId = invoiceSubscriptionId(invoice);
    if (isIgnored(event, eventAccount, subId, null, profile, 'customer')) {
      return ignored(event, eventAccount, subId, profile);
    }
    return { kind: 'reconcile', userId: profile.id, customerId, email: profile.email };
  }

  return { kind: 'none' };
}
