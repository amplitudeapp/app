import Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import {
  checkoutEventStatus,
  hasLinkedLifetime,
  hasStripeAccess,
  isActiveAdminGrant,
  isResourceMissing,
  nextCustomerId,
  normalisedMonthlyPrice,
  pickActiveAcrossAccounts,
  portalAccountFor,
  stripeAccountPatch,
  stripeSecretSettingKey,
  verifyWithEitherSecret,
  type AccountFindings,
} from './stripeAccountGuard';

const nothing = (account: 'fr' | 'ae'): AccountFindings => ({
  account,
  hasLifetime: false,
  activeSubscriptionId: null,
});

describe("reconcile on the FR account alone (today's behaviour, transition)", () => {
  it('an active FR subscription keeps access', () => {
    expect(
      pickActiveAcrossAccounts([{ ...nothing('fr'), activeSubscriptionId: 'sub_fr' }], null)
    ).toEqual({ kind: 'subscription', account: 'fr', subscriptionId: 'sub_fr' });
  });

  it('a cancelled FR subscription with nothing else wipes access', () => {
    expect(pickActiveAcrossAccounts([nothing('fr')], null)).toEqual({ kind: 'wipe' });
  });

  it('a lifetime purchase found on Stripe wins over a subscription', () => {
    expect(
      pickActiveAcrossAccounts([{ account: 'fr', hasLifetime: true, activeSubscriptionId: 'sub_fr' }], null)
    ).toEqual({ kind: 'lifetime', account: 'fr' });
  });

  it('a lifetime access stored in the database is kept', () => {
    expect(pickActiveAcrossAccounts([nothing('fr')], 'lifetime')).toEqual({
      kind: 'restore_lifetime_from_db',
    });
  });

  it('no Stripe client at all still honours the database', () => {
    expect(pickActiveAcrossAccounts([], 'lifetime')).toEqual({ kind: 'restore_lifetime_from_db' });
    expect(pickActiveAcrossAccounts([], null)).toEqual({ kind: 'wipe' });
  });
});

describe('pickActiveAcrossAccounts with both accounts', () => {
  it('AE active and FR cancelled gives AE', () => {
    expect(
      pickActiveAcrossAccounts([nothing('fr'), { ...nothing('ae'), activeSubscriptionId: 'sub_ae' }], null)
    ).toEqual({ kind: 'subscription', account: 'ae', subscriptionId: 'sub_ae' });
  });

  it('FR active and nothing on AE gives FR', () => {
    expect(
      pickActiveAcrossAccounts([{ ...nothing('fr'), activeSubscriptionId: 'sub_fr' }, nothing('ae')], null)
    ).toEqual({ kind: 'subscription', account: 'fr', subscriptionId: 'sub_fr' });
  });

  it('prefers AE when both accounts are active (migration overlap)', () => {
    expect(
      pickActiveAcrossAccounts(
        [
          { ...nothing('fr'), activeSubscriptionId: 'sub_fr' },
          { ...nothing('ae'), activeSubscriptionId: 'sub_ae' },
        ],
        null
      )
    ).toEqual({ kind: 'subscription', account: 'ae', subscriptionId: 'sub_ae' });
  });

  it('nothing anywhere but an admin grant in the database keeps access untouched', () => {
    expect(pickActiveAcrossAccounts([nothing('fr'), nothing('ae')], 'admin_grant')).toEqual({
      kind: 'keep_admin_grant',
    });
  });

  it('nothing anywhere wipes', () => {
    expect(pickActiveAcrossAccounts([nothing('fr'), nothing('ae')], null)).toEqual({ kind: 'wipe' });
  });

  it.each([
    [[nothing('fr'), nothing('ae')]],
    [[nothing('ae'), nothing('fr')]],
    [[{ ...nothing('fr'), activeSubscriptionId: 'sub_fr' }, nothing('ae')]],
    [[nothing('ae'), { ...nothing('fr'), activeSubscriptionId: 'sub_fr' }]],
    [[{ ...nothing('ae'), activeSubscriptionId: 'sub_ae' }, nothing('fr')]],
    [[{ ...nothing('ae'), hasLifetime: true }, nothing('fr')]],
  ])('never wipes while any account or the database grants access: %j', (findings) => {
    for (const db of ['lifetime', 'admin_grant', null] as const) {
      const anything = findings.some((f) => f.hasLifetime || f.activeSubscriptionId) || db !== null;
      expect(pickActiveAcrossAccounts(findings, db).kind === 'wipe').toBe(!anything);
    }
  });
});

describe('normalisedMonthlyPrice', () => {
  it.each([
    [2490, 'month', 1, 24.9],
    [11940, 'month', 6, 19.9],
    [29800, 'year', 1, 24.83],
    [49800, 'year', 1, 41.5],
  ] as const)('%i cents every %s x%i is %d a month', (amount, interval, count, expected) => {
    expect(normalisedMonthlyPrice(amount, interval, count)).toBe(expected);
  });

  it('returns null when the amount is unknown', () => {
    expect(normalisedMonthlyPrice(null, 'month', 1)).toBeNull();
  });
});

describe('stripeSecretSettingKey', () => {
  it('keeps the FR key name unchanged', () => {
    expect(stripeSecretSettingKey('fr')).toBe('stripe_secret_key');
  });

  it('stores the UAE key separately', () => {
    expect(stripeSecretSettingKey('ae')).toBe('stripe_secret_key_ae');
  });
});

describe('portalAccountFor', () => {
  it.each([
    [{ stripe_account: 'ae' }, 'ae'],
    [{ stripe_account: 'fr' }, 'fr'],
    [{ stripe_account: null }, 'fr'],
    [{ stripe_account: 'us' }, 'fr'],
    [null, 'fr'],
  ] as const)('%j opens the %s portal', (profile, expected) => {
    expect(portalAccountFor(profile)).toBe(expected);
  });
});

describe('stripeAccountPatch', () => {
  it('writes ae when the AE account bills the member', () => {
    expect(stripeAccountPatch('ae')).toEqual({ stripe_account: 'ae' });
  });

  it('never moves a member back to fr', () => {
    expect(stripeAccountPatch('fr')).toEqual({});
  });
});

describe('nextCustomerId', () => {
  it('fills an empty customer id', () => {
    expect(nextCustomerId(null, 'cus_new')).toBe('cus_new');
  });

  it('keeps writing the same customer id', () => {
    expect(nextCustomerId('cus_same', 'cus_same')).toBe('cus_same');
  });

  it('R7: never overwrites another customer id', () => {
    expect(nextCustomerId('cus_old', 'cus_other')).toBeNull();
  });

  it('writes nothing without an incoming customer id', () => {
    expect(nextCustomerId('cus_old', null)).toBeNull();
    expect(nextCustomerId(null, undefined)).toBeNull();
  });
});

describe('isResourceMissing', () => {
  it.each([
    [{ code: 'resource_missing' }, true],
    [{ raw: { code: 'resource_missing' } }, true],
    [{ code: 'card_declined' }, false],
    [new Error('boom'), false],
    [null, false],
    ['resource_missing', false],
  ])('%j -> %s', (error, expected) => {
    expect(isResourceMissing(error)).toBe(expected);
  });
});

describe('isActiveAdminGrant', () => {
  const now = new Date('2027-01-10T00:00:00Z');

  it('an active grant without Stripe subscription and a future expiry counts', () => {
    expect(
      isActiveAdminGrant(
        { status: 'active', stripe_subscription_id: null, expires_at: '2027-03-01T00:00:00Z' },
        now
      )
    ).toBe(true);
  });

  it('a trial grant (grace_period) counts', () => {
    expect(
      isActiveAdminGrant(
        { status: 'grace_period', stripe_subscription_id: null, expires_at: '2027-02-01T00:00:00Z' },
        now
      )
    ).toBe(true);
  });

  it.each([
    [{ status: 'active', stripe_subscription_id: null, expires_at: '2027-01-01T00:00:00Z' }],
    [{ status: 'active', stripe_subscription_id: 'sub_1', expires_at: '2027-03-01T00:00:00Z' }],
    [{ status: 'cancelled', stripe_subscription_id: null, expires_at: '2027-03-01T00:00:00Z' }],
    [{ status: 'active', stripe_subscription_id: null, expires_at: null }],
  ])('does not count %j', (row) => {
    expect(isActiveAdminGrant(row, now)).toBe(false);
  });
});

describe('checkoutEventStatus', () => {
  it.each([
    [{ status: 'complete', payment_status: 'paid' }, 'active'],
    [{ status: 'complete', payment_status: 'no_payment_required' }, 'active'],
    [{ status: 'complete', payment_status: 'unpaid' }, 'incomplete'],
    [{ status: 'open', payment_status: 'unpaid' }, 'incomplete'],
  ] as const)('%j -> %s', (session, expected) => {
    expect(checkoutEventStatus(session)).toBe(expected);
  });
});

describe('verifyWithEitherSecret (real Stripe signatures)', () => {
  const frSecret = 'whsec_fr_test';
  const aeSecret = 'whsec_ae_test';
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'customer.subscription.deleted' });
  const verifier = (header: string) => (secret: string) =>
    Stripe.webhooks.constructEventAsync(payload, header, secret);
  const candidates = [
    { account: 'fr' as const, secret: frSecret },
    { account: 'ae' as const, secret: aeSecret },
  ];

  it('an event signed by FR is FR', async () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: frSecret });
    const result = await verifyWithEitherSecret(verifier(header), candidates);
    expect(result.account).toBe('fr');
    expect(result.event.id).toBe('evt_1');
  });

  it('an event signed by AE is AE', async () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: aeSecret });
    const result = await verifyWithEitherSecret(verifier(header), candidates);
    expect(result.account).toBe('ae');
  });

  it('an event signed by another secret is rejected', async () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_intruder' });
    await expect(verifyWithEitherSecret(verifier(header), candidates)).rejects.toThrow();
  });

  it('an unset AE secret is skipped and FR still works', async () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: frSecret });
    const result = await verifyWithEitherSecret(verifier(header), [
      { account: 'fr', secret: frSecret },
      { account: 'ae', secret: undefined },
    ]);
    expect(result.account).toBe('fr');
  });

  it('an unset AE secret never accepts an AE signature', async () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: aeSecret });
    await expect(
      verifyWithEitherSecret(verifier(header), [
        { account: 'fr', secret: frSecret },
        { account: 'ae', secret: '' },
      ])
    ).rejects.toThrow();
  });

  it('no secret at all is rejected', async () => {
    await expect(verifyWithEitherSecret(async () => ({}), [{ account: 'fr', secret: undefined }])).rejects.toThrow(
      /No webhook secret/
    );
  });
});

describe('F3: access-only findings never beat a linked one', () => {
  const frLeftover = (f: Partial<AccountFindings>): AccountFindings => ({
    ...nothing('fr'),
    subscriptionLink: 'access_only',
    lifetimeLink: 'access_only',
    ...f,
  });

  it('a linked AE sub wins over a leftover FR sub of an AE member', () => {
    expect(
      pickActiveAcrossAccounts(
        [frLeftover({ activeSubscriptionId: 'sub_fr' }), { ...nothing('ae'), activeSubscriptionId: 'sub_ae' }],
        null
      )
    ).toEqual({ kind: 'subscription', account: 'ae', subscriptionId: 'sub_ae' });
  });

  it('a leftover FR sub grants access without linking', () => {
    expect(pickActiveAcrossAccounts([nothing('ae'), frLeftover({ activeSubscriptionId: 'sub_fr' })], null)).toEqual({
      kind: 'subscription',
      account: 'fr',
      subscriptionId: 'sub_fr',
      accessOnly: true,
    });
  });

  it('a leftover FR lifetime grants access without linking', () => {
    expect(pickActiveAcrossAccounts([nothing('ae'), frLeftover({ hasLifetime: true })], null)).toEqual({
      kind: 'lifetime',
      account: 'fr',
      accessOnly: true,
    });
  });

  it.each([
    [[{ ...nothing('ae'), activeSubscriptionId: 'sub_ae' }, frLeftover({ activeSubscriptionId: 'sub_fr', hasLifetime: true })]],
    [[frLeftover({ activeSubscriptionId: 'sub_fr' }), { ...nothing('ae'), hasLifetime: true }]],
  ])('property: a linked finding is always picked over an access-only one: %j', (findings) => {
    const choice = pickActiveAcrossAccounts(findings, null);
    expect(choice.kind === 'subscription' || choice.kind === 'lifetime').toBe(true);
    expect((choice as { accessOnly?: boolean }).accessOnly).toBeUndefined();
  });
});

describe('rule 2: a refused UAE object never grants access', () => {
  const refusedAe = (f: Partial<AccountFindings> = {}): AccountFindings => ({
    ...nothing('ae'),
    activeSubscriptionId: 'sub_ae',
    subscriptionLink: 'refused',
    ...f,
  });

  it('a refused UAE subscription alone grants nothing', () => {
    expect(pickActiveAcrossAccounts([nothing('fr'), refusedAe()], null)).toEqual({ kind: 'wipe' });
  });

  it('a refused UAE subscription does not hide an admin grant or a lifetime in the database', () => {
    expect(pickActiveAcrossAccounts([nothing('fr'), refusedAe()], 'admin_grant')).toEqual({ kind: 'keep_admin_grant' });
    expect(pickActiveAcrossAccounts([nothing('fr'), refusedAe()], 'lifetime')).toEqual({ kind: 'restore_lifetime_from_db' });
    expect(hasStripeAccess([nothing('fr'), refusedAe()])).toBe(false);
  });

  it('a live FR subscription still wins', () => {
    expect(
      pickActiveAcrossAccounts([{ ...nothing('fr'), activeSubscriptionId: 'sub_fr' }, refusedAe()], null)
    ).toEqual({ kind: 'subscription', account: 'fr', subscriptionId: 'sub_fr' });
  });

  it('a refused UAE lifetime grants nothing and does not stop the subscription search', () => {
    const refusedLifetime: AccountFindings = { ...nothing('ae'), hasLifetime: true, lifetimeLink: 'refused' };
    expect(hasStripeAccess([nothing('fr'), refusedLifetime])).toBe(false);
    expect(hasLinkedLifetime([nothing('fr'), refusedLifetime])).toBe(false);
    expect(pickActiveAcrossAccounts([{ ...nothing('fr'), activeSubscriptionId: 'sub_fr' }, refusedLifetime], null)).toEqual({
      kind: 'subscription',
      account: 'fr',
      subscriptionId: 'sub_fr',
    });
  });

  const links = [undefined, 'link', 'access_only', 'refused'] as const;
  const cases = links.flatMap((fr) =>
    links.flatMap((ae) =>
      links.map((aeLifetime) => [
        { ...nothing('fr'), activeSubscriptionId: 'sub_fr', subscriptionLink: fr },
        { ...nothing('ae'), activeSubscriptionId: 'sub_ae', subscriptionLink: ae, hasLifetime: true, lifetimeLink: aeLifetime },
      ])
    )
  );

  it.each(cases)('property: never picks a refused subscription or lifetime (%j)', (...findings) => {
    const choice = pickActiveAcrossAccounts(findings as AccountFindings[], null);
    if (choice.kind !== 'subscription' && choice.kind !== 'lifetime') return;
    const picked = (findings as AccountFindings[]).find((f) => f.account === choice.account)!;
    expect(choice.kind === 'lifetime' ? picked.lifetimeLink : picked.subscriptionLink).not.toBe('refused');
  });
});
