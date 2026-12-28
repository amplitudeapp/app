import { describe, expect, it } from 'vitest';
import {
  canReconcileWith,
  configuredAccounts,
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
