// Run with: deno test supabase/functions/_shared/stripeSubscription.deno-test.ts
// Drives the real reconcile code with in-memory Supabase and Stripe fakes.
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import type Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import {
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
  const from = (table: string) => {
    let op: 'select' | 'update' | 'upsert' = 'select';
    let payload: Record<string, unknown> = {};
    const filters: string[] = [];
    const result = () => {
      if (op !== 'select') {
        writes.push({ table, op, payload, filters });
        return { data: null, error: null };
      }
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
  return { client: { from } as unknown as SupabaseClient, writes };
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
    customers: { list: () => Promise.resolve({ data: [] }) },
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

/** A Stripe account that only knows its own customers; any other id is resource_missing. */
function fakeAccount(customers: Record<string, Customer>, byEmail: Record<string, string[]> = {}) {
  const known = (id: string) => customers[id];
  const allSubs = Object.values(customers).flatMap((c) => c.subs ?? []);
  return {
    customers: {
      list: ({ email }: { email: string }) =>
        Promise.resolve({ data: (byEmail[email] ?? []).map((id) => ({ id })) }),
    },
    checkout: {
      sessions: {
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

Deno.test('N1: an AE subscription found by email only grants nothing and never moves the FR member', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { subs: [sub('sub_ae', 'active')] } }, { [email]: ['cus_AE'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: false, status: 'pending_support' });
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => u.subscription_status === 'active'), false);
  assertEquals(updates.some((u) => 'stripe_customer_id' in u || 'stripe_account' in u), false);
  assertEquals(writes.some((w) => w.table === 'subscriptions' && w.payload.stripe_subscription_id === 'sub_ae'), false);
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
  const updates = profileUpdates(writes).filter((u) => !('pending_ae_subscription_id' in u));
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

Deno.test('R1: an AE lifetime found by email only grants lifetime access without linking', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email } });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE: { sessions: [lifetimeSession('cus_AE')] } }, { [email]: ['cus_AE'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active', plan: 'lifetime' });
  const [update] = profileUpdates(writes);
  assertEquals(update.subscription_plan, 'lifetime');
  assertEquals('stripe_subscription_id' in update, false);
  assertEquals('stripe_customer_id' in update, false);
  assertEquals('stripe_account' in update, false);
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

Deno.test('R1: an AE member is not relinked to another AE customer found by email', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_AE', stripe_subscription_id: 'sub_ae', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({}, {}),
    // The stored customer is unknown on AE, so the lookup falls back to the email.
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_ae_2', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_AE', email);
  assertEquals(result, { active: false, status: 'pending_support' });
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => u.subscription_status === 'active'), false);
  assertEquals(updates.some((u) => u.stripe_subscription_id === 'sub_ae_2' || 'stripe_customer_id' in u), false);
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

Deno.test('N1: a lapsed FR member who buys the UAE payment link with her email is not given unmanageable access', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: null, subscription_status: 'none', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result.active, false);
  // Property: no active status unless the billing subscription is stored on the profile.
  for (const update of profileUpdates(writes)) {
    if (update.subscription_status === 'active' || update.subscription_status === 'trial') {
      assertEquals(update.stripe_subscription_id, 'sub_AE');
    }
  }
  assertEquals(writes.some((w) => w.table === 'subscriptions' && w.payload.stripe_subscription_id === 'sub_AE'), false);
});

Deno.test('N1: an unproven AE subscription does not hide an admin grant', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', subscription_status: 'active', subscription_plan: 'annual', email },
    grantRows: [{ status: 'active', stripe_subscription_id: null, expires_at: '2999-01-01T00:00:00Z' }],
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: {} }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email);
  assertEquals(result, { active: true, status: 'active', plan: 'annual' });
  assertEquals(profileUpdates(writes).filter((u) => !('pending_ae_subscription_id' in u)).length, 0);
});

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

const alerts = () => {
  const sent: Record<string, unknown>[] = [];
  return { sent, alert: (a: Record<string, unknown>) => (sent.push(a), Promise.resolve()) };
};

const billingKeys = ['stripe_customer_id', 'stripe_subscription_id', 'stripe_account'];

Deno.test('N3: a lapsed FR member who buys the UAE payment link is flagged for support, alerted, not wiped', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', subscription_status: 'expired', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'canceled'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email, { alert });
  assertEquals(result, { active: false, status: 'pending_support' });
  assertEquals(sent, [
    { userId, account: 'ae', subscriptionId: 'sub_AE', customerId: 'cus_AE2', storedCustomerId: 'cus_FR' },
  ]);
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => u.pending_ae_subscription_id === 'sub_AE' && u.pending_ae_customer_id === 'cus_AE2'), true);
  // Never linked, never wiped: the stored ids stay as they are.
  for (const update of updates) for (const key of billingKeys) assertEquals(key in update, false, key);
  assertEquals(updates.some((u) => u.subscription_status === 'active' || u.subscription_status === 'trial'), false);
  assertEquals(writes.some((w) => w.table === 'subscriptions'), false);
});

Deno.test('N3: a lapsed AE member whose own customer still exists, re-subscribing with a new customer, is flagged', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_account: 'ae', stripe_customer_id: 'cus_AE1', stripe_subscription_id: 'sub_AE1', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({}, {}),
    ae: fakeAccount(
      {
        cus_AE1: { subs: [{ ...sub('sub_AE1', 'canceled'), customer: 'cus_AE1' }] },
        cus_AE2: { subs: [{ ...sub('sub_AE2', 'active'), customer: 'cus_AE2' }] },
      },
      { [email]: ['cus_AE1', 'cus_AE2'] }
    ),
  };
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_AE1', email, { alert });
  assertEquals(result, { active: false, status: 'pending_support' });
  assertEquals(sent.length, 1);
  assertEquals(sent[0].subscriptionId, 'sub_AE2');
  for (const update of profileUpdates(writes)) for (const key of billingKeys) assertEquals(key in update, false, key);
});

Deno.test('N3: the same pending subscription is not alerted twice', async () => {
  const { client } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', email, pending_ae_subscription_id: 'sub_AE', pending_ae_customer_id: 'cus_AE2' },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: {} }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email, { alert });
  assertEquals(result.status, 'pending_support');
  assertEquals(sent.length, 0);
});

Deno.test('N3: an FR member still paying FR who also bought the UAE link is kept on FR and the double bill is alerted', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', stripe_subscription_id: 'sub_fr', email },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: { subs: [{ ...sub('sub_fr', 'active'), customer: 'cus_FR' }] } }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email, { alert });
  assertEquals(result, { active: true, status: 'active' });
  assertEquals(sent.length, 1);
  const updates = profileUpdates(writes);
  assertEquals(updates.some((u) => u.stripe_subscription_id === 'sub_fr'), true);
  assertEquals(updates.some((u) => u.stripe_subscription_id === 'sub_AE' || 'stripe_account' in u), false);
});

Deno.test('N3: a pending subscription that stopped billing is cleared without an alert', async () => {
  const { client, writes } = fakeSupabase({
    profile: { stripe_customer_id: 'cus_FR', email, pending_ae_subscription_id: 'sub_AE', pending_ae_customer_id: 'cus_AE2' },
  });
  const clients: StripeClients = {
    fr: fakeAccount({ cus_FR: {} }, { [email]: ['cus_FR'] }),
    ae: fakeAccount({ cus_AE2: { subs: [{ ...sub('sub_AE', 'canceled'), customer: 'cus_AE2' }] } }, { [email]: ['cus_AE2'] }),
  };
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, clients, userId, 'cus_FR', email, { alert });
  assertEquals(result, { active: false, status: 'none' });
  assertEquals(sent.length, 0);
  assertEquals(profileUpdates(writes).some((u) => u.pending_ae_subscription_id === null), true);
});

Deno.test('transition: a stored FR customer with no live subscription still never falls back to another FR customer', async () => {
  const { client, writes } = fakeSupabase({ profile: { stripe_customer_id: 'cus_FR', email } });
  const fr = fakeAccount({ cus_FR: { subs: [sub('sub_fr', 'canceled')] }, cus_other: { subs: [sub('sub_x', 'active')] } }, {
    [email]: ['cus_other'],
  });
  const { sent, alert } = alerts();
  const result = await reconcileProfileSubscription(client, { fr }, userId, 'cus_FR', email, { alert });
  assertEquals(result, { active: false, status: 'none' });
  assertEquals(sent.length, 0);
  assertEquals(profileUpdates(writes).some((u) => 'pending_ae_subscription_id' in u), false);
});

for (const stored of ['cus_FR', 'cus_AE1', null]) {
  for (const profileAccount of ['fr', 'ae']) {
    Deno.test(`N3 property: never a silent wipe while a live AE subscription exists for her email (${profileAccount}, ${stored})`, async () => {
      const { client, writes } = fakeSupabase({
        profile: { stripe_account: profileAccount, stripe_customer_id: stored, stripe_subscription_id: 'sub_old', email },
      });
      const clients: StripeClients = {
        fr: fakeAccount(stored === 'cus_FR' ? { cus_FR: {} } : {}, stored === 'cus_FR' ? { [email]: ['cus_FR'] } : {}),
        ae: fakeAccount(
          { ...(stored === 'cus_AE1' ? { cus_AE1: {} } : {}), cus_AE2: { subs: [{ ...sub('sub_AE', 'active'), customer: 'cus_AE2' }] } },
          { [email]: stored === 'cus_AE1' ? ['cus_AE1', 'cus_AE2'] : ['cus_AE2'] }
        ),
      };
      const { sent, alert } = alerts();
      const result = await reconcileProfileSubscription(client, clients, userId, stored, email, { alert });
      const updates = profileUpdates(writes);
      const wiped = updates.some((u) => u.stripe_subscription_id === null && u.subscription_status === 'none');
      assertEquals(wiped, false);
      assertEquals(result.status === 'none', false);
      assertEquals(sent.length, 1);
      for (const update of updates) assertEquals(update.stripe_subscription_id === 'sub_AE', false);
    });
  }
}
