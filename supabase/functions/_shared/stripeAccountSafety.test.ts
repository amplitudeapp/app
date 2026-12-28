import { describe, expect, it } from 'vitest';
import {
  canReconcileWith,
  configuredAccounts,
  emailMatchMayLink,
  isLiveSubscriptionStatus,
  isSameMember,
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

  it('an AE object that may not be linked is refused, whatever the profile account', () => {
    expect(subscriptionLinkFor('fr', 'ae', false)).toBe('refused');
    expect(subscriptionLinkFor('ae', 'ae', false)).toBe('refused');
    expect(subscriptionLinkFor(null, 'ae', false)).toBe('refused');
  });

  it('transition: an FR member is still linked to an FR subscription found by email', () => {
    expect(subscriptionLinkFor('fr', 'fr', false)).toBe('link');
  });

  it.each(
    profileAccounts.flatMap((p) =>
      (['fr', 'ae'] as StripeAccount[]).flatMap((s) => [true, false].map((linkable) => [p, s, linkable] as const))
    )
  )('property: profile %s, object on %s, linkable %s never leaves a UAE object access-only', (p, s, linkable) => {
    const link = subscriptionLinkFor(p, s, linkable);
    if (s === 'ae') expect(link).toBe(linkable ? 'link' : 'refused');
    if (p === 'ae' && s === 'fr') expect(link).toBe('access_only');
  });
});

describe('rule 2: an email-matched UAE object links only a member with no live subscription anywhere', () => {
  it.each([
    ['active', true],
    ['trialing', true],
    ['past_due', true],
    ['unpaid', true],
    ['canceled', false],
    ['incomplete', false],
    ['incomplete_expired', false],
    ['paused', false],
  ])('%s is live: %s', (status, live) => {
    expect(isLiveSubscriptionStatus(status)).toBe(live);
  });

  it('a lapsed member (no live sub) is linked to the UAE subscription she just bought', () => {
    expect(emailMatchMayLink(['sub_AE'], 'sub_AE')).toBe(true);
    expect(emailMatchMayLink([], 'sub_AE')).toBe(true);
    expect(emailMatchMayLink([], null)).toBe(true);
  });

  it('a member with a live FR sub is not linked', () => {
    expect(emailMatchMayLink(['sub_FR', 'sub_AE'], 'sub_AE')).toBe(false);
    expect(emailMatchMayLink(['sub_FR'], null)).toBe(false);
  });

  const ids = ['sub_FR', 'sub_AE', 'sub_X'];
  const subsets = ids.flatMap((a, i) => [[a], ...ids.slice(i + 1).map((b) => [a, b])]);
  it.each(subsets.flatMap((live) => [null, 'sub_AE'].map((candidate) => [live, candidate] as const)))(
    'property: with live %j and candidate %s, linking implies no other live sub',
    (live, candidate) => {
      const otherLive = live.some((id) => id !== candidate);
      expect(emailMatchMayLink(live, candidate)).toBe(!otherLive);
    }
  );
});
