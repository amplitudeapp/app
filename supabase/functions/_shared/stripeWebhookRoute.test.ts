import { describe, expect, it, vi } from 'vitest';
import type { StripeAccount } from './stripeAccountGuard';
import { routeStripeEvent, type WebhookLookups, type WebhookProfile } from './stripeWebhookRoute';

const profile = (overrides: Partial<WebhookProfile> = {}): WebhookProfile => ({
  id: 'user_1',
  email: 'm@test.local',
  stripe_account: 'fr',
  stripe_subscription_id: 'sub_fr',
  subscription_status: 'active',
  ...overrides,
});

function lookups(opts: {
  byId?: WebhookProfile | null;
  byCustomer?: WebhookProfile | null;
  emailUser?: WebhookProfile | null;
  checkoutEmail?: string | null;
  customerEmail?: string | null;
}): WebhookLookups {
  return {
    profileById: vi.fn(async (id: string) =>
      [opts.byId, opts.emailUser].find((p) => p?.id === id) ?? null
    ),
    profileByCustomer: vi.fn(async () => opts.byCustomer ?? null),
    checkoutEmail: vi.fn(async () => opts.checkoutEmail ?? null),
    customerEmail: vi.fn(async () => opts.customerEmail ?? null),
    userIdFromEmail: vi.fn(async () => opts.emailUser?.id ?? null),
  };
}

const subEvent = (
  type: string,
  sub: { id?: string; status?: string; customer?: string; metadata?: Record<string, string> } = {}
) => ({
  id: 'evt_1',
  type,
  data: {
    object: {
      id: sub.id ?? 'sub_fr',
      status: sub.status ?? 'active',
      customer: sub.customer ?? 'cus_1',
      metadata: sub.metadata ?? {},
    },
  },
});

const checkoutEvent = (session: Record<string, unknown>) => ({
  id: 'evt_c',
  type: 'checkout.session.completed',
  data: {
    object: {
      id: 'cs_1',
      status: 'complete',
      payment_status: 'paid',
      mode: 'subscription',
      customer: 'cus_1',
      subscription: 'sub_ae',
      metadata: {},
      client_reference_id: null,
      ...session,
    },
  },
});

const invoiceEvent = (subscription: string | null, customer = 'cus_1') => ({
  id: 'evt_i',
  type: 'invoice.payment_failed',
  data: { object: { customer, subscription } },
});

describe("transition: today's FR webhook routing", () => {
  it('FR created found by metadata syncs the subscription and notifies', async () => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.created', { metadata: { supabase_user_id: 'user_1' } }),
      'fr',
      lookups({ byId: profile() })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', userId: 'user_1', subscriptionId: 'sub_fr', notifyAdmin: true });
  });

  it('FR updated found by customer syncs without notifying', async () => {
    const route = await routeStripeEvent(subEvent('customer.subscription.updated'), 'fr', lookups({ byCustomer: profile() }));
    expect(route).toMatchObject({ kind: 'sync_subscription', userId: 'user_1', customerId: 'cus_1', notifyAdmin: false });
  });

  it('FR deleted found by customer reconciles', async () => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.deleted', { status: 'canceled' }),
      'fr',
      lookups({ byCustomer: profile() })
    );
    expect(route).toEqual({ kind: 'reconcile', userId: 'user_1', customerId: 'cus_1', email: 'm@test.local' });
  });

  it('FR payment_failed reconciles', async () => {
    const route = await routeStripeEvent(invoiceEvent('sub_fr'), 'fr', lookups({ byCustomer: profile() }));
    expect(route).toEqual({ kind: 'reconcile', userId: 'user_1', customerId: 'cus_1', email: 'm@test.local' });
  });

  it('FR checkout with metadata syncs the subscription', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ subscription: 'sub_fr', metadata: { supabase_user_id: 'user_1' } }),
      'fr',
      lookups({ byId: profile({ subscription_status: 'none', stripe_subscription_id: null }) })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', userId: 'user_1', subscriptionId: 'sub_fr', notifyAdmin: true });
  });

  it('FR one-time checkout syncs a lifetime purchase', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ mode: 'payment', subscription: null, client_reference_id: 'user_1' }),
      'fr',
      lookups({ byId: profile() })
    );
    expect(route).toMatchObject({ kind: 'sync_lifetime', userId: 'user_1', customerId: 'cus_1' });
  });

  it('an unknown customer with no email does nothing', async () => {
    const route = await routeStripeEvent(subEvent('customer.subscription.updated'), 'fr', lookups({}));
    expect(route.kind).toBe('none');
  });
});

describe('R1/R2/R5 end to end: an FR event never touches an AE member', () => {
  const ae = profile({ stripe_account: 'ae', stripe_subscription_id: 'sub_ae' });

  it.each([
    ['R1 deleted by metadata', subEvent('customer.subscription.deleted', { status: 'canceled', metadata: { supabase_user_id: 'user_1' } }), { byId: ae }],
    ['R1 deleted by customer', subEvent('customer.subscription.deleted', { status: 'canceled' }), { byCustomer: ae }],
    ['R2 cancel_at_period_end by metadata', subEvent('customer.subscription.updated', { metadata: { supabase_user_id: 'user_1' } }), { byId: ae }],
    ['R2 cancel_at_period_end by customer', subEvent('customer.subscription.updated'), { byCustomer: ae }],
    ['R5 payment_failed', invoiceEvent('sub_fr'), { byCustomer: ae }],
  ] as const)('%s is ignored', async (_label, event, found) => {
    const route = await routeStripeEvent(event, 'fr', lookups(found));
    expect(route.kind).toBe('ignore');
  });

  it('decides on the profile found by metadata, not on another one found by customer', async () => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.deleted', { status: 'canceled', metadata: { supabase_user_id: 'user_1' } }),
      'fr',
      lookups({ byId: ae, byCustomer: profile({ id: 'user_2' }) })
    );
    expect(route.kind).toBe('ignore');
  });
});

describe('AE events', () => {
  it('AE created on a migrated FR member found by metadata switches her', async () => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.created', { id: 'sub_ae', metadata: { supabase_user_id: 'user_1' } }),
      'ae',
      lookups({ byId: profile() })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', subscriptionId: 'sub_ae', account: 'ae' });
  });

  it('AE created on a migrated FR member found by the copied customer switches her', async () => {
    const route = await routeStripeEvent(subEvent('customer.subscription.created', { id: 'sub_ae' }), 'ae', lookups({ byCustomer: profile() }));
    expect(route).toMatchObject({ kind: 'sync_subscription', account: 'ae' });
  });

  it('SEC-1: AE payment link checkout matched by email does not move an active FR member', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_new' }),
      'ae',
      lookups({ emailUser: profile(), checkoutEmail: 'm@test.local' })
    );
    expect(route.kind).toBe('ignore');
  });

  it('SEC-1: AE created matched by the customer email does not move an active FR member', async () => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.created', { id: 'sub_ae', customer: 'cus_new' }),
      'ae',
      lookups({ emailUser: profile(), customerEmail: 'm@test.local' })
    );
    expect(route.kind).toBe('ignore');
  });

  it('F2: a new buyer on the AE payment link goes to reconcile, which checks every account before linking her', async () => {
    const newcomer = profile({ stripe_subscription_id: null, subscription_status: 'none' });
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_new' }),
      'ae',
      lookups({ emailUser: newcomer, checkoutEmail: 'm@test.local' })
    );
    expect(route).toEqual({
      kind: 'reconcile',
      userId: 'user_1',
      customerId: null,
      email: 'm@test.local',
      candidate: { account: 'ae', customerId: 'cus_new', notifyAdmin: true },
    });
  });

  it.each(['fr', 'ae'] as StripeAccount[])('the route always carries the account that sent the event (%s)', async (account) => {
    const route = await routeStripeEvent(
      subEvent('customer.subscription.updated', { metadata: { supabase_user_id: 'user_1' } }),
      account,
      lookups({ byId: profile({ stripe_account: account }) })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', account });
  });
});

describe('R2: an email match on AE never stores a customer id', () => {
  /** Mirrors the real lookups: profiles live in one store, userIdFromEmail used to write the customer. */
  function store(member: WebhookProfile & { stripe_customer_id: string | null }) {
    const profiles = [member];
    const calls: unknown[][] = [];
    const looked: WebhookLookups = {
      profileById: async (id) => profiles.find((p) => p.id === id) ?? null,
      profileByCustomer: async (customerId) => profiles.find((p) => p.stripe_customer_id === customerId) ?? null,
      checkoutEmail: async () => member.email,
      customerEmail: async () => member.email,
      userIdFromEmail: async (...args: unknown[]) => {
        calls.push(args);
        const [, customerId] = args as [string, string | null | undefined];
        if (customerId && !member.stripe_customer_id) member.stripe_customer_id = customerId;
        return member.id;
      },
    };
    return { looked, member, calls };
  }

  it('an email-identified AE event on a member with access goes to reconcile without storing the customer', async () => {
    const { looked, member, calls } = store({
      ...profile({ stripe_subscription_id: null, subscription_status: 'active' }),
      stripe_customer_id: null,
    });
    for (const type of ['customer.subscription.created', 'customer.subscription.updated']) {
      const route = await routeStripeEvent(subEvent(type, { id: 'sub_ae', customer: 'cus_AE' }), 'ae', looked);
      expect(route).toEqual({
        kind: 'reconcile',
        userId: 'user_1',
        customerId: null,
        email: 'm@test.local',
        candidate: { account: 'ae', customerId: 'cus_AE', notifyAdmin: type === 'customer.subscription.created' },
      });
    }
    expect(member.stripe_customer_id).toBeNull();
    expect(calls.every((args) => args[1] == null)).toBe(true);
  });

  it('a member whose FR sub may still bill (expired = past_due/unpaid) is ignored', async () => {
    const { looked } = store({
      ...profile({ stripe_subscription_id: 'sub_fr', subscription_status: 'expired' }),
      stripe_customer_id: 'cus_FR',
    });
    const route = await routeStripeEvent(checkoutEvent({ customer: 'cus_AE' }), 'ae', looked);
    expect(route.kind).toBe('ignore');
  });

  it('rule 2: a lapsed FR member buying the UAE payment link with her email goes to reconcile, which links her', async () => {
    const { looked, member } = store({
      ...profile({ stripe_subscription_id: null, subscription_status: 'none' }),
      stripe_customer_id: 'cus_FR',
    });
    const route = await routeStripeEvent(checkoutEvent({ customer: 'cus_AE2', subscription: 'sub_AE' }), 'ae', looked);
    expect(route).toEqual({
      kind: 'reconcile',
      userId: 'user_1',
      customerId: null,
      email: 'm@test.local',
      candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: true },
    });
    expect(member.stripe_customer_id).toBe('cus_FR');
  });

  it('rule 2: a member with a live FR sub buying UAE by email is ignored, nothing to write', async () => {
    const { looked, member } = store({
      ...profile({ stripe_subscription_id: 'sub_fr', subscription_status: 'active' }),
      stripe_customer_id: 'cus_FR',
    });
    for (const event of [
      checkoutEvent({ customer: 'cus_AE2', subscription: 'sub_AE' }),
      checkoutEvent({ mode: 'payment', subscription: null, customer: 'cus_AE2' }),
      subEvent('customer.subscription.created', { id: 'sub_AE', customer: 'cus_AE2' }),
      subEvent('customer.subscription.updated', { id: 'sub_AE', customer: 'cus_AE2' }),
    ]) {
      expect((await routeStripeEvent(event, 'ae', looked)).kind).toBe('ignore');
    }
    expect(member.stripe_customer_id).toBe('cus_FR');
  });

  const footprints: Array<Partial<WebhookProfile> & { stripe_customer_id: string | null }> = [
    { stripe_subscription_id: 'sub_fr', subscription_status: 'active', stripe_customer_id: 'cus_FR' },
    { stripe_subscription_id: 'sub_fr', subscription_status: 'trial', stripe_customer_id: null },
    { stripe_subscription_id: 'sub_fr', subscription_status: 'expired', stripe_customer_id: 'cus_FR' },
    { stripe_subscription_id: 'sub_fr', subscription_status: 'none', stripe_customer_id: 'cus_FR' },
    { stripe_subscription_id: null, subscription_status: 'none', stripe_customer_id: 'cus_FR' },
    { stripe_subscription_id: null, subscription_status: 'active', stripe_customer_id: null },
    { stripe_account: 'ae', stripe_subscription_id: 'sub_ae', subscription_status: 'active', stripe_customer_id: 'cus_AE' },
  ];
  it.each(footprints)('property: an email-matched UAE event never routes a direct write for %j', async (overrides) => {
    const { looked } = store({ ...profile(), ...overrides } as WebhookProfile & { stripe_customer_id: string | null });
    for (const event of [
      checkoutEvent({ customer: 'cus_AE2', subscription: 'sub_AE' }),
      checkoutEvent({ mode: 'payment', subscription: null, customer: 'cus_AE2' }),
      subEvent('customer.subscription.created', { id: 'sub_AE', customer: 'cus_AE2' }),
    ]) {
      const route = await routeStripeEvent(event, 'ae', looked);
      expect(['ignore', 'reconcile']).toContain(route.kind);
      if (route.kind === 'reconcile') expect(route.customerId).toBeNull();
      const live = overrides.stripe_subscription_id && ['active', 'trial', 'expired'].includes(overrides.subscription_status ?? '');
      if (live) expect(route.kind).toBe('ignore');
    }
  });

  it('an email match whose stored customer is the event customer counts as the same member', async () => {
    const { looked } = store({
      ...profile({ stripe_account: 'ae', stripe_subscription_id: 'sub_ae', subscription_status: 'active' }),
      stripe_customer_id: 'cus_AE',
    });
    const route = await routeStripeEvent(checkoutEvent({ customer: 'cus_AE', subscription: 'sub_ae' }), 'ae', looked);
    expect(route).toMatchObject({ kind: 'sync_subscription', subscriptionId: 'sub_ae', account: 'ae' });
  });

  it('F2: a new buyer on the AE payment link hands her AE customer to reconcile as a read-only candidate', async () => {
    const { looked, member } = store({
      ...profile({ stripe_subscription_id: null, subscription_status: 'none' }),
      stripe_customer_id: null,
    });
    const route = await routeStripeEvent(checkoutEvent({ customer: 'cus_AE' }), 'ae', looked);
    expect(route).toMatchObject({ kind: 'reconcile', customerId: null, candidate: { account: 'ae', customerId: 'cus_AE' } });
    expect(member.stripe_customer_id).toBeNull();
  });
});

describe('N2: a client_reference_id set on a UAE payment link proves nothing', () => {
  const victim = (overrides: Partial<WebhookProfile> = {}) => ({
    ...profile({ stripe_subscription_id: 'sub_fr', subscription_status: 'active' }),
    stripe_customer_id: 'cus_FR',
    ...overrides,
  });

  it('a UAE lifetime session carrying only her user id is ignored for a paying FR member', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ mode: 'payment', subscription: null, customer: 'cus_buyer', client_reference_id: 'user_1' }),
      'ae',
      lookups({ byId: victim() })
    );
    expect(route.kind).toBe('ignore');
  });

  it('a UAE subscription session carrying only her user id is left to reconcile for a lapsed member with a customer', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_buyer', client_reference_id: 'user_1' }),
      'ae',
      lookups({ byId: victim({ stripe_subscription_id: null, subscription_status: 'none' }) })
    );
    expect(route).toEqual({ kind: 'reconcile', userId: 'user_1', customerId: null, email: 'm@test.local' });
    expect(route).not.toHaveProperty('candidate');
  });

  it('client_reference_id with the same customer still counts as the same member', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_FR', client_reference_id: 'user_1' }),
      'ae',
      lookups({ byId: victim() })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', account: 'ae', customerId: 'cus_FR' });
  });

  it('metadata.supabase_user_id still proves the member', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_AE', client_reference_id: 'user_1', metadata: { supabase_user_id: 'user_1' } }),
      'ae',
      lookups({ byId: victim() })
    );
    expect(route).toMatchObject({ kind: 'sync_subscription', account: 'ae' });
  });

  it('F2: a brand-new member found by client_reference_id on AE is left to reconcile, without the buyer as candidate', async () => {
    const route = await routeStripeEvent(
      checkoutEvent({ customer: 'cus_AE', client_reference_id: 'user_1' }),
      'ae',
      lookups({ byId: victim({ stripe_customer_id: null, stripe_subscription_id: null, subscription_status: 'none' }) })
    );
    expect(route).toMatchObject({ kind: 'reconcile', customerId: null });
    expect(route).not.toHaveProperty('candidate');
  });
});
