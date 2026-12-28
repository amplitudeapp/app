import { describe, expect, it } from 'vitest';
import {
  canReconcileWith,
  configuredAccounts,
  isSameMember,
  recurringLinkFor,
  subscriptionLinkFor,
  syncAccountFor,
  type StripeAccount,
} from './stripeAccountGuard';

const profileAccounts: (string | null)[] = ['fr', 'ae', null, 'unknown'];
const configuredSets: StripeAccount[][] = [[], ['fr'], ['ae'], ['fr', 'ae']];

describe('canReconcileWith (F2: never decide without the account that bills the member)', () => {
  it("transition: an FR member with only the FR client reconciles as today", () => {
    expect(canReconcileWith('fr', ['fr'])).toBe(true);
  });

  it('an AE member without the AE client cannot be reconciled', () => {
    expect(canReconcileWith('ae', ['fr'])).toBe(false);
  });

  it.each(profileAccounts.flatMap((p) => configuredSets.map((c) => [p, c] as const)))(
    'profile %s with clients %j is blocked only when it is AE and AE is missing',
    (profileAccount, configured) => {
      const blocked = profileAccount === 'ae' && !configured.includes('ae');
      expect(canReconcileWith(profileAccount, configured)).toBe(!blocked);
    }
  );
});

describe('syncAccountFor (F2: no silent fallback to FR for an AE member)', () => {
  it('transition: an FR member uses the FR client', () => {
    expect(syncAccountFor('fr', ['fr'])).toBe('fr');
    expect(syncAccountFor(null, ['fr'])).toBe('fr');
  });

  it('an AE member uses the AE client', () => {
    expect(syncAccountFor('ae', ['fr', 'ae'])).toBe('ae');
  });

  it.each(profileAccounts.flatMap((p) => configuredSets.map((c) => [p, c] as const)))(
    'profile %s with clients %j never falls back to another account',
    (profileAccount, configured) => {
      const own: StripeAccount = profileAccount === 'ae' ? 'ae' : 'fr';
      expect(syncAccountFor(profileAccount, configured)).toBe(configured.includes(own) ? own : null);
    }
  );
});

describe('subscriptionLinkFor (F3: one-way move stays consistent)', () => {
  it('transition: an FR member is linked to its FR subscription', () => {
    expect(subscriptionLinkFor('fr', 'fr')).toBe('link');
  });

  it('an AE member is never linked to an FR subscription, it only keeps the access', () => {
    expect(subscriptionLinkFor('ae', 'fr')).toBe('access_only');
  });

  it.each(
    profileAccounts.flatMap((p) => (['fr', 'ae'] as StripeAccount[]).map((s) => [p, s] as const))
  )('profile %s with a subscription on %s', (profileAccount, subscriptionAccount) => {
    const expected = profileAccount === 'ae' && subscriptionAccount === 'fr' ? 'access_only' : 'link';
    expect(subscriptionLinkFor(profileAccount, subscriptionAccount)).toBe(expected);
  });
});

describe('configuredAccounts', () => {
  it.each([
    [{}, []],
    [{ fr: 1 }, ['fr']],
    [{ ae: 1 }, ['ae']],
    [{ fr: 1, ae: 1 }, ['ae', 'fr']],
    [{ fr: undefined, ae: 1 }, ['ae']],
  ])('%j gives %j', (clients, expected) => {
    expect(configuredAccounts(clients)).toEqual(expected);
  });
});

describe('R1: a UAE object only links a member with proof it is the same member', () => {
  it.each([
    [{ userId: 'u1', storedCustomerId: 'cus_1', objectCustomerId: 'cus_1', metadataUserId: null }, true],
    [{ userId: 'u1', storedCustomerId: 'cus_FR', objectCustomerId: 'cus_AE', metadataUserId: 'u1' }, true],
    [{ userId: 'u1', storedCustomerId: 'cus_FR', objectCustomerId: 'cus_AE', metadataUserId: null }, false],
    [{ userId: 'u1', storedCustomerId: null, objectCustomerId: 'cus_AE', metadataUserId: null }, false],
    [{ userId: 'u1', storedCustomerId: null, objectCustomerId: null, metadataUserId: null }, false],
    [{ userId: 'u1', storedCustomerId: 'cus_FR', objectCustomerId: 'cus_AE', metadataUserId: 'u2' }, false],
  ])('isSameMember(%j) is %s', (input, expected) => {
    expect(isSameMember(input)).toBe(expected);
  });

  it('an AE subscription found by email alone only grants access, whatever the profile account', () => {
    expect(subscriptionLinkFor('fr', 'ae', false)).toBe('access_only');
    expect(subscriptionLinkFor('ae', 'ae', false)).toBe('access_only');
    expect(subscriptionLinkFor(null, 'ae', false)).toBe('access_only');
  });

  it('transition: an FR member is still linked to an FR subscription found by email', () => {
    expect(subscriptionLinkFor('fr', 'fr', false)).toBe('link');
  });

  it.each(
    profileAccounts.flatMap((p) =>
      (['fr', 'ae'] as StripeAccount[]).flatMap((s) => [true, false].map((proven) => [p, s, proven] as const))
    )
  )('property: profile %s, sub on %s, proven %s never links an unproven AE sub', (p, s, proven) => {
    const link = subscriptionLinkFor(p, s, proven);
    if (s === 'ae' && !proven) expect(link).toBe('access_only');
    if (p === 'ae' && s === 'fr') expect(link).toBe('access_only');
  });
});

describe('N1: an unproven live UAE subscription grants nothing', () => {
  it('a UAE subscription without proof is refused, whatever the profile account', () => {
    expect(recurringLinkFor('fr', 'ae', false)).toBe('refused');
    expect(recurringLinkFor('ae', 'ae', false)).toBe('refused');
    expect(recurringLinkFor(null, 'ae', false)).toBe('refused');
  });

  it('a proven UAE subscription is linked', () => {
    expect(recurringLinkFor('fr', 'ae', true)).toBe('link');
    expect(recurringLinkFor('ae', 'ae', true)).toBe('link');
  });

  it('transition: FR subscriptions keep their link rules', () => {
    expect(recurringLinkFor('fr', 'fr', false)).toBe('link');
    expect(recurringLinkFor('ae', 'fr', true)).toBe('access_only');
  });

  it.each(
    profileAccounts.flatMap((p) =>
      (['fr', 'ae'] as StripeAccount[]).flatMap((s) => [true, false].map((proven) => [p, s, proven] as const))
    )
  )('property: profile %s, sub on %s, proven %s never leaves a UAE sub billing behind access-only', (p, s, proven) => {
    const link = recurringLinkFor(p, s, proven);
    if (s === 'ae') expect(link).not.toBe('access_only');
    if (s === 'ae' && !proven) expect(link).toBe('refused');
  });
});
