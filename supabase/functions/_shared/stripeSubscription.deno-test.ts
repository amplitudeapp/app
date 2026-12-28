// Run with: deno test supabase/functions/_shared/stripeSubscription.deno-test.ts
// Drives the real reconcile code with in-memory Supabase and Stripe fakes.
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import type Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import {
  activateCheckoutSession,
  getAllStripeClients,
  reconcileProfileSubscription,
  syncSubscriptionProfile,
  type StripeClients,
} from './stripeSubscription.ts';

type Write = { table: string; op: 'update' | 'upsert'; payload: Record<string, unknown>; filters: string[] };

type Db = {
  profile: Record<string, unknown>;
  lifetimeRows?: unknown[];
  grantRows?: unknown[];
  settings?: Record<string, string>;
};

function fakeSupabase(db: Db) {
  const writes: Write[] = [];
  const reads: string[] = [];
  const from = (table: string) => {
    let op: 'select' | 'update' | 'upsert' = 'select';
    let payload: Record<string, unknown> = {};
    const filters: string[] = [];
    const result = () => {
      if (op !== 'select') {
        writes.push({ table, op, payload, filters });
        return { data: null, error: null };
      }
      reads.push(`${table}:${filters.join(',')}`);
      if (table === 'profiles') return { data: db.profile, error: null };
      if (table === 'app_settings') {
        const key = filters.find((f) => f.startsWith('eq:key='))?.slice('eq:key='.length) ?? '';
        const value = db.settings?.[key];
        return { data: value ? { value } : null, error: null };
      }
      if (table === 'subscriptions') {
        const isGrantQuery = filters.some((f) => f.startsWith('in:status'));
        return { data: isGrantQuery ? db.grantRows ?? [] : db.lifetimeRows ?? [], error: null };
      }
      return { data: null, error: null };
    };
    const builder = {
      select: () => builder,
      update: (p: Record<string, unknown>) => ((op = 'update'), (payload = p), builder),
      upsert: (p: Record<string, unknown>) => ((op = 'upsert'), (payload = p), builder),
      eq: (c: string, v: unknown) => (filters.push(`eq:${c}=${v}`), builder),
      neq: (c: string, v: unknown) => (filters.push(`neq:${c}=${v}`), builder),
      is: (c: string, v: unknown) => (filters.push(`is:${c}=${v}`), builder),
      in: (c: string, v: unknown) => (filters.push(`in:${c}=${v}`), builder),
      maybeSingle: () => Promise.resolve(result()),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve, reject),
    };
    return builder;
  };
  return { client: { from } as unknown as SupabaseClient, writes, reads };
}

const missing = () => Promise.reject({ code: 'resource_missing' });

function sub(id: string, status: string): Record<string, unknown> {
  return {
    id,
    status,
    customer: 'cus_1',
    metadata: {},
    current_period_end: 1_900_000_000,
    items: {
      data: [
        { price: { id: 'price_1', product: 'prod_1', unit_amount: 11940, recurring: { interval: 'month', interval_count: 6 } } },
      ],
    },
  };
}

function fakeStripe(opts: { subs?: Record<string, unknown>[]; customerMissing?: boolean }) {
  const subs = opts.subs ?? [];
  return {
    customers: { list: () => Promise.resolve({ data: [] }), search: () => Promise.resolve({ data: [] }) },
    checkout: { sessions: { list: () => (opts.customerMissing ? missing() : Promise.resolve({ data: [] })) } },
    subscriptions: {
      list: () => (opts.customerMissing ? missing() : Promise.resolve({ data: subs })),
      retrieve: (id: string) => {
        const found = subs.find((s) => s.id === id);
        return found ? Promise.resolve(found) : missing();
      },
    },
  } as unknown as Stripe;
}

type Customer = { subs?: Record<string, unknown>[]; sessions?: Record<string, unknown>[] };

/**
 * A Stripe account that only knows its own customers; any other id is resource_missing.
 * Like Stripe, list({ email }) is case-sensitive and search is case-insensitive but may lag.
 */
function fakeAccount(
  customers: Record<string, Customer>,
  byEmail: Record<string, string[]> = {},
  opts: { searchLags?: boolean; sessions?: Record<string, unknown>[] } = {}
) {
  const known = (id: string) => customers[id];
  const allSubs = Object.values(customers).flatMap((c) => c.subs ?? []);
  const searches: string[] = [];
  return {
    searches,
    customers: {
      list: ({ email }: { email: string }) =>
        Promise.resolve({ data: (byEmail[email] ?? []).map((id) => ({ id })) }),
      search: ({ query }: { query: string }) => {
        searches.push(query);
        const wanted = /^email:'(.*)'$/.exec(query)?.[1]?.toLowerCase();
        const ids = opts.searchLags
          ? []
          : Object.entries(byEmail).flatMap(([e, list]) => (e.toLowerCase() === wanted ? list : []));
        return Promise.resolve({ data: ids.map((id) => ({ id })) });
      },
    },
    checkout: {
      sessions: {
        retrieve: (id: string) => {
          const found = (opts.sessions ?? []).find((s) => s.id === id);
          return found ? Promise.resolve(found) : missing();
        },
        list: ({ customer }: { customer: string }) =>
          known(customer) ? Promise.resolve({ data: known(customer).sessions ?? [] }) : missing(),
        listLineItems: () => Promise.resolve({ data: [] }),
      },
    },
    subscriptions: {
      list: ({ customer }: { customer: string }) =>
        known(customer) ? Promise.resolve({ data: known(customer).subs ?? [] }) : missing(),
      retrieve: (id: string) => {
        const found = allSubs.find((s) => s.id === id);
        return found ? Promise.resolve(found) : missing();
      },
    },
  } as unknown as Stripe;
}

const lifetimeSession = (customer: string) => ({
  id: 'cs_life',
  customer,
  mode: 'payment',
  payment_status: 'paid',
  created: 1_800_000_000,
  metadata: {},
});

const profileUpdates = (writes: Write[]) =>
  writes.filter((w) => w.table === 'profiles' && w.op === 'update').map((w) => w.payload);

const userId = 'user_1';

Deno.test('transition: FR only, active subscription keeps access without touching stripe_account', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_1', email: 'a@test.local' } });
  const clients: StripeClients = { fr: fakeStripe({ subs: [sub('sub_fr', 'active')] }) };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', 'a@test.local');
  assertEquals(result, { active: true, status: 'active' });
  const [update] = profileUpdates(writes);
  assertEquals(update.stripe_subscription_id, 'sub_fr');
  assertEquals(update.subscription_status, 'active');
  assertEquals('stripe_account' in update, false);
});

Deno.test('transition: FR only, cancelled with nothing else wipes access', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_1' } });
  const clients: StripeClients = { fr: fakeStripe({ subs: [sub('sub_fr', 'canceled')] }) };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', null);
  assertEquals(result, { active: false, status: 'none' });
  assertEquals(profileUpdates(writes)[0].subscription_status, 'none');
  assertEquals(profileUpdates(writes)[0].stripe_subscription_id, null);
});

Deno.test('transition: FR only, lifetime stored in the database is kept', async () => {
  const { client, writes } = fakeSupabase({
    profile: { subscription_plan: 'lifetime', subscription_status: 'active' },
  });
  const clients: StripeClients = { fr: fakeStripe({}) };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', null);
  assertEquals(result, { active: true, status: 'active', plan: 'lifetime' });
  assertEquals(profileUpdates(writes)[0].subscription_plan, 'lifetime');
});

Deno.test('an AE account that does not know the customer behaves like FR only', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_1' } });
  const clients: StripeClients = {
    fr: fakeStripe({ subs: [sub('sub_fr', 'active')] }),
    ae: fakeStripe({ customerMissing: true }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', null);
  assertEquals(result, { active: true, status: 'active' });
  const [update] = profileUpdates(writes);
  assertEquals(update.stripe_subscription_id, 'sub_fr');
  assertEquals('stripe_account' in update, false);
});

Deno.test('R1: FR cancelled but AE active keeps access and moves the member to AE in one update', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_1' } });
  const clients: StripeClients = {
    fr: fakeStripe({ subs: [sub('sub_fr', 'canceled')] }),
    ae: fakeStripe({ subs: [sub('sub_ae', 'active')] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', null);
  assertEquals(result, { active: true, status: 'active' });
  const updates = profileUpdates(writes);
  assertEquals(updates.length, 1);
  assertEquals(updates[0].stripe_subscription_id, 'sub_ae');
  assertEquals(updates[0].stripe_account, 'ae');
});

Deno.test('R9: nothing on Stripe but an admin grant in the database is not wiped', async () => {
  const { client, writes } = fakeSupabase({
    profile: { subscription_status: 'active', subscription_plan: 'annual' },
    grantRows: [{ status: 'active', stripe_subscription_id: null, expires_at: '2999-01-01T00:00:00Z' }],
  });
  const clients: StripeClients = { fr: fakeStripe({}) };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', null);
  assertEquals(result, { active: true, status: 'active', plan: 'annual' });
  assertEquals(profileUpdates(writes).length, 0);
});

Deno.test('syncing an AE subscription writes stripe_account with the subscription fields', async () => {
  const { client, writes } = fakeSupabase({ profile: {} });
  const ae = fakeStripe({ subs: [sub('sub_ae', 'active')] });
  await syncSubscriptionProfile(client, ae, userId, 'sub_ae', 'cus_1', { account: 'ae', clients: { ae } });
  const [update] = profileUpdates(writes);
  assertEquals(update.stripe_account, 'ae');
  assertEquals(update.stripe_subscription_id, 'sub_ae');
  const upsert = writes.find((w) => w.table === 'subscriptions' && w.op === 'upsert');
  assertEquals(upsert?.payload.price_monthly, 19.9);
  const cleanup = writes.find((w) => w.table === 'subscriptions' && w.op === 'update');
  assertEquals(cleanup?.payload.status, 'cancelled');
  assertEquals(cleanup?.filters.includes('neq:stripe_subscription_id=sub_ae'), true);
});

Deno.test('syncing an FR subscription never writes stripe_account', async () => {
  const { client, writes } = fakeSupabase({ profile: {} });
  const fr = fakeStripe({ subs: [sub('sub_fr', 'active')] });
  await syncSubscriptionProfile(client, fr, userId, 'sub_fr', 'cus_1', { clients: { fr } });
  assertEquals('stripe_account' in profileUpdates(writes)[0], false);
});

const email = 'm@test.local';

Deno.test('F1: an AE customer id unknown on FR still finds the live FR subscription by email', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_new', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'active')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_new: { subs: [sub('sub_ae', 'canceled')] } }, { [email]: ['cus_new'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_new', email);
  assertEquals(result, { active: true, status: 'active' });
  assertEquals(profileUpdates(writes).some((u) => u.subscription_status === 'none'), false);
});

Deno.test('R1: an AE subscription found by email never takes over an FR member whose FR sub still bills', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
  });
  const frSub = { ...sub('sub_fr', 'active'), customer: 'cus_FR' };
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [frSub] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { subs: [{ ...sub('sub_ae', 'active'), customer: 'cus_AE' }] } }, { [email]: ['cus_AE'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active' });
  const updates = profileUpdates(writes);
  assertEquals(updates.length, 1);
  assertEquals(updates[0].stripe_subscription_id, 'sub_fr');
  assertEquals(updates[0].stripe_customer_id, 'cus_FR');
  assertEquals('stripe_account' in updates[0], false);
});

Deno.test('R1: an AE lifetime found by email never switches an FR member or drops her live FR sub', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'active'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { sessions: [lifetimeSession('cus_AE')] } }, { [email]: ['cus_AE'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active' });
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => 'stripe_account' in u), false);
  assertEquals(updates.some((u) => u.stripe_subscription_id === null), false);
  assertEquals(updates.some((u) => u.stripe_customer_id === 'cus_AE'), false);
});

Deno.test('rule 2: a lapsed member buying a UAE lifetime with her email is linked to it', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email } });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { sessions: [lifetimeSession('cus_AE')] } }, { [email]: ['cus_AE'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, null, email);
  assertEquals(result, { active: true, status: 'active', plan: 'lifetime' });
  const [update] = profileUpdates(writes);
  assertEquals(update.subscription_plan, 'lifetime');
  assertEquals(update.stripe_account, 'ae');
  assertEquals(update.stripe_customer_id, 'cus_AE');
  assertEquals(update.stripe_subscription_id, null);
});

Deno.test('R1: an AE subscription found by email but carrying the member id in metadata moves her', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email } });
  const aeSub = { ...sub('sub_ae', 'active'), customer: 'cus_AE', metadata: { supabase_user_id: userId } };
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { subs: [aeSub] } }, { [email]: ['cus_AE'] }),
  };
  await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  const [update] = profileUpdates(writes);
  assertEquals(update.stripe_subscription_id, 'sub_ae');
  assertEquals(update.stripe_account, 'ae');
  assertEquals(update.stripe_customer_id, 'cus_AE');
});

Deno.test('rule 2: an AE member whose own AE sub may still bill is not relinked to another AE customer found by email', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_AE', stripe_subscription_id: 'sub_ae', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({}, {}),
    ae: fakeAccount(
      {
        cus_AE: { subs: [{ ...sub('sub_ae', 'past_due'), customer: 'cus_AE' }] },
        cus_AE2: { subs: [{ ...sub('sub_ae_2', 'active'), customer: 'cus_AE2' }] },
      },
      { [email]: ['cus_AE2'] }
    ),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_AE', email);
  assertEquals(result.active, false);
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => u.subscription_status === 'active'), false);
  assertEquals(updates.some((u) => u.stripe_subscription_id === 'sub_ae_2' || 'stripe_customer_id' in u), false);
  assertEquals(writes.some((w) => w.payload.stripe_subscription_id === 'sub_ae_2'), false);
});

Deno.test('F1: a foreign customer id does not hide a lifetime purchase found by email', async () => {
  const { client } = fakeSupabase({ profile: { stripe_account: 'ae', stripe_customer_id: 'cus_new', email } });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { sessions: [lifetimeSession('cus_FR')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_new: { subs: [sub('sub_ae', 'canceled')] } }, { [email]: ['cus_new'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_new', email);
  assertEquals(result, { active: true, status: 'active', plan: 'lifetime' });
});

Deno.test('transition: a stored FR customer that exists is used as today, without an email lookup', async () => {
  const { client } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email } });
  const fr = fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] }, cus_other: { subs: [sub('sub_x', 'active')] } }, {
    [email]: ['cus_other'],
  });
  const result = await reconcileProfileSubscription(client, { fr }, userId, 'cus_FR', email);
  assertEquals(result, { active: false, status: 'none' });
});

Deno.test('F2: an AE member is never reconciled without the AE client', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_account: 'ae', stripe_customer_id: 'cus_1' } });
  const clients: StripeClients = { fr: fakeStripe({ subs: [sub('sub_fr', 'canceled')] }) };
  let error: unknown = null;
  await reconcileProfileSubscription(client, clients, userId, 'cus_1', null).catch((e) => (error = e));
  assertEquals(error instanceof Error, true);
  assertEquals(writes.length, 0);
});

Deno.test('F2: a stored AE key that cannot be decrypted is an error, not "no AE"', async () => {
  const { client } = fakeSupabase({ profile: {}, settings: { stripe_secret_key_ae: 'not-encrypted' } });
  let error: unknown = null;
  await getAllStripeClients(client, 'some-key').catch((e) => (error = e));
  assertEquals(error instanceof Error, true);
});

Deno.test('transition: no AE key stored means only FR exists', async () => {
  const { client } = fakeSupabase({ profile: {} });
  assertEquals(await getAllStripeClients(client, 'some-key'), {});
});

Deno.test('F3: an AE member keeps access from a leftover FR subscription without being linked to it', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_ae', email },
  });
  const clients: StripeClients = {
    fr: fakeStripe({ subs: [sub('sub_fr', 'active')] }),
    ae: fakeStripe({ subs: [sub('sub_ae', 'canceled')] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_1', email);
  assertEquals(result, { active: true, status: 'active' });
  const [update] = profileUpdates(writes);
  assertEquals(update.subscription_status, 'active');
  assertEquals(update.subscription_expires_at, new Date(1_900_000_000 * 1000).toISOString());
  assertEquals('stripe_subscription_id' in update, false);
  assertEquals('stripe_customer_id' in update, false);
  assertEquals('stripe_account' in update, false);
});

function assertLinkedToUae(writes: Write[]) {
  const [update] = profileUpdates(writes);
  assertEquals(update.subscription_status, 'active');
  assertEquals(update.stripe_subscription_id, 'sub_AE');
  assertEquals(update.stripe_customer_id, 'cus_AE2');
  assertEquals(update.stripe_account, 'ae');
  assertEquals(writes.some((w) => w.table === 'subscriptions' && w.payload.stripe_subscription_id === 'sub_AE'), true);
}

Deno.test('rule 2: a lapsed FR member buying the UAE payment link with her email is linked, switched to ae and gets access', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: null, subscription_status: 'none', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, null, email);
  assertEquals(result, { active: true, status: 'active' });
  assertLinkedToUae(writes);
});

Deno.test('rule 2: the same lapsed member is linked even when her FR customer was copied to the UAE account', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: null, subscription_status: 'none', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount(
      { cus_FR: {}, cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } },
      { [email]: ['cus_FR', 'cus_AE2'] }
    ),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active' });
  assertLinkedToUae(writes);
});

Deno.test('rule 2: an admin-granted member with no live sub who buys UAE by email is linked', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', subscription_status: 'active', subscription_plan: 'annual', email },
    grantRows: [{ status: 'active', stripe_subscription_id: null, expires_at: '2999-01-01T00:00:00Z' }],
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: {} }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertLinkedToUae(writes);
});

for (const frStatus of ['active', 'trialing', 'past_due', 'unpaid']) {
  for (const aeObject of ['subscription', 'lifetime'] as const) {
    Deno.test(`property: an email-matched UAE ${aeObject} never writes while an FR sub is ${frStatus}`, async () => {
      const { client, writes } = fakeSupabase({
        profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
      });
      const aeCustomer: Customer =
        aeObject === 'subscription'
          ? { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] }
          : { sessions: [lifetimeSession('cus_AE2')] };
      const clients: StripeClients = {
        fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', frStatus), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
        ae: fakeAccount({ cus_AE2: aeCustomer }, { [email]: ['cus_AE2'] }),
      };
      await reconcileProfileSubscription(client, clients, userId, null, email);
      for (const w of writes) {
        assertEquals(w.payload.stripe_subscription_id === 'sub_AE', false);
        assertEquals(w.payload.stripe_customer_id === 'cus_AE2', false);
        assertEquals('stripe_account' in w.payload, false);
        assertEquals(w.payload.subscription_plan === 'lifetime', false);
      }
    });
  }
}

Deno.test('N1: once support adds her user id to the UAE subscription metadata, it is linked', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: null, subscription_status: 'none', email },
  });
  const aeSub = { ...sub('sub_AE', 'active'), customer: 'cus_AE2', metadata: { supabase_user_id: userId } };
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: {} }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [aeSub] } }, { [email]: ['cus_AE2'] }),
  };
  await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  const [update] = profileUpdates(writes);
  assertEquals(update.stripe_subscription_id, 'sub_AE');
  assertEquals(update.stripe_account, 'ae');
});

Deno.test('N2: a UAE lifetime session with only client_reference_id does not stop the subscription search or move her', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
  });
  const forged = { ...lifetimeSession('cus_buyer'), client_reference_id: userId };
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'active'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_buyer: { sessions: [forged] } }, { [email]: ['cus_buyer'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active' });
  const updates = profileUpdates(writes);
  assertEquals(updates.length, 1);
  assertEquals(updates[0].stripe_subscription_id, 'sub_fr');
  assertEquals(updates.some((u) => 'stripe_account' in u || u.stripe_customer_id === 'cus_buyer'), false);
});

const marie = 'marie@test.local';
const typedMarie = 'Marie@test.local';
const lapsedMarie = () =>
  fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: null, subscription_status: 'none', email: marie },
  });
const frCanceled = () =>
  fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] } }, { [marie]: ['cus_FR'] });
const aeTypedWithCapital = (opts: { searchLags?: boolean } = {}) =>
  fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [typedMarie]: ['cus_AE2'] }, opts);

Deno.test('F1: the event customer is read as a candidate when Stripe stored a capitalised email and search lags', async () => {
  const { client, writes } = lapsedMarie();
  const clients: StripeClients = { fr: frCanceled(), ae: aeTypedWithCapital({ searchLags: true }) };
  const result = await reconcileProfileSubscription(client, clients, userId, null, marie, {
    candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: false },
  });
  assertEquals(result, { active: true, status: 'active' });
  assertLinkedToUae(writes);
});

Deno.test('F1: without a candidate, the AE customer stored with a capitalised email is still found', async () => {
  const { client, writes } = lapsedMarie();
  const clients: StripeClients = { fr: frCanceled(), ae: aeTypedWithCapital() };
  const result = await reconcileProfileSubscription(client, clients, userId, null, marie);
  assertEquals(result, { active: true, status: 'active' });
  assertLinkedToUae(writes);
});

Deno.test('F1: a live FR sub under a capitalised email blocks an email-matched UAE link', async () => {
  const { client, writes } = lapsedMarie();
  const clients: StripeClients = {
    fr: fakeAccount(
      {
        cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] },
        cus_FR2: { subs: [{ ...sub('sub_fr2', 'active'), customer: 'cus_FR2' }] },
      },
      { [marie]: ['cus_FR'], [typedMarie]: ['cus_FR2'] }
    ),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [marie]: ['cus_AE2'] }),
  };
  await reconcileProfileSubscription(client, clients, userId, null, marie, {
    candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: false },
  });
  for (const w of writes) {
    assertEquals(w.payload.stripe_subscription_id === 'sub_AE', false);
    assertEquals(w.payload.stripe_customer_id === 'cus_AE2', false);
    assertEquals('stripe_account' in w.payload, false);
  }
});

Deno.test('F1: the candidate is read-only: refused, it is never written', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', subscription_status: 'active', email: marie },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'active'), customer: 'cus_FR' }] } }, { [marie]: ['cus_FR'] }),
    ae: aeTypedWithCapital({ searchLags: true }),
  };
  await reconcileProfileSubscription(client, clients, userId, null, marie, {
    candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: true },
    encryptionKey: 'k',
  });
  assertEquals(writes.some((w) => w.payload.stripe_customer_id === 'cus_AE2' || w.payload.stripe_subscription_id === 'sub_AE'), false);
});

Deno.test('F2: a brand-new profile is not linked to a UAE purchase while an unlinked FR sub found by email still bills', async () => {
  const { client, writes } = fakeSupabase({ profile: { email: marie } });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FRx: { subs: [{ ...sub('sub_frx', 'active'), customer: 'cus_FRx' }] } }, { [marie]: ['cus_FRx'] }),
    ae: aeTypedWithCapital({ searchLags: true }),
  };
  await reconcileProfileSubscription(client, clients, userId, null, marie, {
    candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: true },
  });
  for (const w of writes) {
    assertEquals(w.payload.stripe_subscription_id === 'sub_AE', false);
    assertEquals(w.payload.stripe_customer_id === 'cus_AE2', false);
    assertEquals('stripe_account' in w.payload, false);
  }
});

Deno.test('F2: a brand-new buyer on the UAE payment link is linked by reconcile and the admin is notified', async () => {
  const { client, writes, reads } = fakeSupabase({ profile: { email: marie } });
  const clients: StripeClients = { fr: fakeAccount({}, {}), ae: aeTypedWithCapital({ searchLags: true }) };
  const result = await reconcileProfileSubscription(client, clients, userId, null, marie, {
    candidate: { account: 'ae', customerId: 'cus_AE2', notifyAdmin: true },
    encryptionKey: 'k',
  });
  assertEquals(result, { active: true, status: 'active' });
  assertLinkedToUae(writes);
  assertEquals(reads.includes('app_settings:eq:key=subscription_notify_email'), true);
});

Deno.test('a reconcile that is not about a new purchase never notifies the admin', async () => {
  const { client, reads } = lapsedMarie();
  const clients: StripeClients = { fr: frCanceled(), ae: aeTypedWithCapital() };
  await reconcileProfileSubscription(client, clients, userId, null, marie, { encryptionKey: 'k' });
  assertEquals(reads.includes('app_settings:eq:key=subscription_notify_email'), false);
});

Deno.test('transition: an FR-only reconcile never calls Stripe search', async () => {
  const { client } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email: marie } });
  const fr = fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] } }, { [typedMarie]: ['cus_FR2'] });
  await reconcileProfileSubscription(client, { fr }, userId, 'cus_FR', marie);
  assertEquals((fr as unknown as { searches: string[] }).searches, []);
});

const uaeSession = (metadata: Record<string, string>) => ({
  id: 'cs_ae',
  mode: 'subscription',
  status: 'complete',
  payment_status: 'paid',
  customer: 'cus_AE3',
  subscription: 'sub_AE2',
  customer_details: { email: marie },
  metadata,
  client_reference_id: null,
});

Deno.test('F3: a UAE checkout session matched only by email is not synced directly', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_AE1', stripe_subscription_id: 'sub_AE1', email: marie },
  });
  const ae = fakeAccount(
    {
      cus_AE1: { subs: [{ ...sub('sub_AE1', 'active'), customer: 'cus_AE1' }] },
      cus_AE3: { subs: [{ ...sub('sub_AE2', 'active'), customer: 'cus_AE3' }] },
    },
    {},
    { sessions: [uaeSession({})] }
  );
  const result = await activateCheckoutSession(client, ae, userId, marie, 'cs_ae', { account: 'ae', clients: { ae } });
  assertEquals(result.active, false);
  assertEquals(writes.length, 0);
});

Deno.test('F3: a UAE checkout session carrying her user id in metadata is still synced', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_account: 'ae', email: marie } });
  const ae = fakeAccount(
    { cus_AE3: { subs: [{ ...sub('sub_AE2', 'active'), customer: 'cus_AE3' }] } },
    {},
    { sessions: [uaeSession({ supabase_user_id: userId })] }
  );
  const result = await activateCheckoutSession(client, ae, userId, marie, 'cs_ae', { account: 'ae', clients: { ae } });
  assertEquals(result.active, true);
  assertEquals(profileUpdates(writes)[0].stripe_subscription_id, 'sub_AE2');
});

Deno.test('transition: an FR checkout session matched by email is still synced directly', async () => {
  const { client, writes } = fakeSupabase({ profile: { email: marie } });
  const fr = fakeAccount(
    { cus_AE3: { subs: [{ ...sub('sub_AE2', 'active'), customer: 'cus_AE3' }] } },
    {},
    { sessions: [uaeSession({})] }
  );
  const result = await activateCheckoutSession(client, fr, userId, marie, 'cs_ae', { clients: { fr } });
  assertEquals(result.active, true);
  assertEquals(profileUpdates(writes)[0].stripe_subscription_id, 'sub_AE2');
});
