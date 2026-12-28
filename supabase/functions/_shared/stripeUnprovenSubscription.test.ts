import { describe, expect, it } from 'vitest';
import {
  type AccountFindings,
  type DbAccess,
  pendingSubscriptionUpdate,
  pickActiveAcrossAccounts,
  type StripeLink,
  unprovenLiveSubscription,
} from './stripeAccountGuard';

const refusedAe = (subscriptionId = 'sub_AE'): AccountFindings => ({
  account: 'ae',
  hasLifetime: false,
  activeSubscriptionId: subscriptionId,
  subscriptionLink: 'refused',
});

const emptyFr: AccountFindings = { account: 'fr', hasLifetime: false, activeSubscriptionId: null };

describe('N3: a refused live UAE subscription is never wiped in silence', () => {
  it('a lapsed member whose only live subscription is unproven is pending support, not wiped', () => {
    expect(pickActiveAcrossAccounts([refusedAe(), emptyFr], null)).toEqual({
      kind: 'pending_support',
      account: 'ae',
      subscriptionId: 'sub_AE',
    });
  });

  it('an admin grant or a lifetime in the database still wins over pending support', () => {
    expect(pickActiveAcrossAccounts([refusedAe(), emptyFr], 'admin_grant')).toEqual({ kind: 'keep_admin_grant' });
    expect(pickActiveAcrossAccounts([refusedAe(), emptyFr], 'lifetime')).toEqual({ kind: 'restore_lifetime_from_db' });
  });

  it('a proven subscription still wins over pending support', () => {
    const fr: AccountFindings = { account: 'fr', hasLifetime: false, activeSubscriptionId: 'sub_fr', subscriptionLink: 'link' };
    expect(pickActiveAcrossAccounts([refusedAe(), fr], null)).toMatchObject({ kind: 'subscription', account: 'fr' });
  });

  it('nothing live at all is still a wipe', () => {
    expect(pickActiveAcrossAccounts([{ ...emptyFr, account: 'ae' }, emptyFr], null)).toEqual({ kind: 'wipe' });
  });

  it('unprovenLiveSubscription returns the refused live subscription only', () => {
    expect(unprovenLiveSubscription([refusedAe('sub_x'), emptyFr])).toEqual({ account: 'ae', subscriptionId: 'sub_x' });
    expect(
      unprovenLiveSubscription([{ account: 'ae', hasLifetime: false, activeSubscriptionId: 'sub_x', subscriptionLink: 'link' }])
    ).toBeNull();
    expect(unprovenLiveSubscription([emptyFr])).toBeNull();
  });

  const links: (StripeLink | undefined)[] = ['link', 'access_only', 'refused', undefined];
  const subs = [null, 'sub_1'];
  const accesses: DbAccess[] = [null, 'admin_grant', 'lifetime'];
  const cases: [AccountFindings[], DbAccess][] = [];
  for (const aeLink of links)
    for (const frLink of links)
      for (const aeSub of subs)
        for (const frSub of subs)
          for (const aeLife of [false, true])
            for (const db of accesses)
              cases.push([
                [
                  { account: 'ae', hasLifetime: aeLife, activeSubscriptionId: aeSub, subscriptionLink: aeLink },
                  { account: 'fr', hasLifetime: false, activeSubscriptionId: frSub, subscriptionLink: frLink },
                ],
                db,
              ]);

  it.each(cases)('property: never a wipe while a refused live subscription was found (%j, %s)', (findings, db) => {
    const choice = pickActiveAcrossAccounts(findings, db);
    if (unprovenLiveSubscription(findings)) expect(choice.kind).not.toBe('wipe');
  });
});

describe('pendingSubscriptionUpdate', () => {
  const found = { account: 'ae' as const, subscriptionId: 'sub_AE', customerId: 'cus_AE2' };

  it('records a new unproven subscription and asks for an alert', () => {
    expect(pendingSubscriptionUpdate({ pending_ae_subscription_id: null }, found)).toEqual({
      patch: { pending_ae_subscription_id: 'sub_AE', pending_ae_customer_id: 'cus_AE2' },
      alert: true,
    });
  });

  it('does not alert twice for the same subscription', () => {
    expect(pendingSubscriptionUpdate({ pending_ae_subscription_id: 'sub_AE' }, found)).toBeNull();
  });

  it('a different unproven subscription is recorded and alerted again', () => {
    expect(pendingSubscriptionUpdate({ pending_ae_subscription_id: 'sub_old' }, found)?.alert).toBe(true);
  });

  it('clears a stored pending subscription that is no longer live, without an alert', () => {
    expect(pendingSubscriptionUpdate({ pending_ae_subscription_id: 'sub_AE' }, null)).toEqual({
      patch: { pending_ae_subscription_id: null, pending_ae_customer_id: null },
      alert: false,
    });
  });

  it('nothing stored and nothing found changes nothing', () => {
    expect(pendingSubscriptionUpdate(null, null)).toBeNull();
  });

  it('property: never writes the billing columns', () => {
    for (const stored of [null, { pending_ae_subscription_id: 'sub_x' }, { pending_ae_subscription_id: null }]) {
      for (const f of [null, found]) {
        const patch = pendingSubscriptionUpdate(stored, f)?.patch ?? {};
        for (const key of ['stripe_customer_id', 'stripe_subscription_id', 'stripe_account', 'subscription_status']) {
          expect(key in patch).toBe(false);
        }
      }
    }
  });
});
