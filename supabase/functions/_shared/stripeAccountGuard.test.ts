import { describe, expect, it } from 'vitest';
import {
  decideSubscriptionEvent,
  invoiceSubscriptionId,
  type GuardProfile,
  type StripeAccount,
  type SubscriptionEventType,
} from './stripeAccountGuard';

const frProfile = (overrides: Partial<GuardProfile> = {}): GuardProfile => ({
  stripe_account: 'fr',
  stripe_subscription_id: 'sub_fr',
  subscription_status: 'active',
  ...overrides,
});

const aeProfile = (overrides: Partial<GuardProfile> = {}): GuardProfile => ({
  stripe_account: 'ae',
  stripe_subscription_id: 'sub_ae',
  subscription_status: 'active',
  ...overrides,
});

describe("today's single-account FR behaviour (transition)", () => {
  it.each([
    ['checkout.session.completed', 'sub_fr', 'active'],
    ['customer.subscription.created', 'sub_fr', 'active'],
    ['customer.subscription.updated', 'sub_fr', 'active'],
    ['customer.subscription.updated', 'sub_fr', 'past_due'],
    ['customer.subscription.updated', 'sub_fr', 'canceled'],
    ['customer.subscription.deleted', 'sub_fr', 'canceled'],
    ['invoice.payment_failed', 'sub_fr', null],
    ['invoice.payment_failed', null, null],
  ] as const)('FR %s on %s (%s) for an FR member is applied', (eventType, eventSubId, eventSubStatus) => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType,
        eventSubId,
        eventSubStatus,
        profile: frProfile(),
      })
    ).toBe('apply');
  });

  it('a new FR subscription for a member without subscription is applied', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.created',
        eventSubId: 'sub_new',
        eventSubStatus: 'active',
        profile: frProfile({ stripe_subscription_id: null, subscription_status: 'none' }),
      })
    ).toBe('apply');
  });

  it('an FR deletion for a lifetime member (no subscription id) still reconciles', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.deleted',
        eventSubId: 'sub_old',
        eventSubStatus: 'canceled',
        profile: frProfile({ stripe_subscription_id: null }),
      })
    ).toBe('apply');
  });

  it('a profile that is not found yet is treated as FR', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'checkout.session.completed',
        eventSubId: 'sub_new',
        eventSubStatus: 'active',
        profile: null,
      })
    ).toBe('apply');
  });
});

describe('regressions from the cutover audit', () => {
  it('R1: FR subscription.deleted on a member moved to AE is ignored', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.deleted',
        eventSubId: 'sub_fr',
        eventSubStatus: 'canceled',
        profile: aeProfile(),
      })
    ).toBe('ignore');
  });

  it('R2: FR updated with cancel_at_period_end on a member moved to AE is ignored', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.updated',
        eventSubId: 'sub_fr',
        eventSubStatus: 'active',
        profile: aeProfile(),
      })
    ).toBe('ignore');
  });

  it('R5: FR invoice.payment_failed on a member moved to AE is ignored', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'invoice.payment_failed',
        eventSubId: 'sub_fr',
        eventSubStatus: null,
        profile: aeProfile(),
      })
    ).toBe('ignore');
  });
});

describe('AE events on an FR member', () => {
  it.each(['active', 'trialing'])('AE created (%s) switches the member to AE', (status) => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'customer.subscription.created',
        eventSubId: 'sub_ae',
        eventSubStatus: status,
        profile: frProfile(),
      })
    ).toBe('apply_and_switch_to_ae');
  });

  it('AE created (incomplete) is ignored', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'customer.subscription.created',
        eventSubId: 'sub_ae',
        eventSubStatus: 'incomplete',
        profile: frProfile(),
      })
    ).toBe('ignore');
  });

  it('AE checkout completed for a brand-new member switches to AE', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'checkout.session.completed',
        eventSubId: 'sub_ae',
        eventSubStatus: 'active',
        profile: frProfile({ stripe_subscription_id: null, subscription_status: 'none' }),
      })
    ).toBe('apply_and_switch_to_ae');
  });

  it.each(['customer.subscription.deleted', 'invoice.payment_failed'] as const)(
    'AE %s on an FR member is ignored',
    (eventType) => {
      expect(
        decideSubscriptionEvent({
          eventAccount: 'ae',
          eventType,
          eventSubId: 'sub_ae',
          eventSubStatus: 'active',
          profile: frProfile(),
        })
      ).toBe('ignore');
    }
  );
});

describe('same account, other subscription', () => {
  it.each(['customer.subscription.deleted', 'invoice.payment_failed'] as const)(
    '%s on a subscription the member no longer uses is ignored',
    (eventType) => {
      expect(
        decideSubscriptionEvent({
          eventAccount: 'ae',
          eventType,
          eventSubId: 'sub_other',
          eventSubStatus: 'canceled',
          profile: aeProfile(),
        })
      ).toBe('ignore');
    }
  );

  it('an inactive update on another subscription does not override an active one', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.updated',
        eventSubId: 'sub_other',
        eventSubStatus: 'incomplete_expired',
        profile: frProfile(),
      })
    ).toBe('ignore');
  });

  it('an active update on another subscription is applied', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'fr',
        eventType: 'customer.subscription.updated',
        eventSubId: 'sub_other',
        eventSubStatus: 'active',
        profile: frProfile(),
      })
    ).toBe('apply');
  });

  it('AE events on an AE member are applied without switching again', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'customer.subscription.deleted',
        eventSubId: 'sub_ae',
        eventSubStatus: 'canceled',
        profile: aeProfile(),
      })
    ).toBe('apply');
  });
});

const accounts: StripeAccount[] = ['fr', 'ae'];
const eventTypes: SubscriptionEventType[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_failed',
];
const eventStatuses = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'paused',
  null,
];
const eventSubIds = ['sub_profile', 'sub_other', null];
const profileSubIds = ['sub_profile', null];
const profileStatuses = ['active', 'trial', 'expired', 'none', null];

const combinations = accounts.flatMap((eventAccount) =>
  accounts.flatMap((profileAccount) =>
    eventTypes.flatMap((eventType) =>
      eventStatuses.flatMap((eventSubStatus) =>
        eventSubIds.flatMap((eventSubId) =>
          profileSubIds.flatMap((profileSubId) =>
            profileStatuses.map((profileStatus) => ({
              eventAccount,
              eventType,
              eventSubId,
              eventSubStatus,
              profile: {
                stripe_account: profileAccount,
                stripe_subscription_id: profileSubId,
                subscription_status: profileStatus,
              },
            }))
          )
        )
      )
    )
  )
);

describe('properties over every combination', () => {
  it('covers a wide space', () => {
    expect(combinations.length).toBe(2 * 2 * 5 * 9 * 3 * 2 * 5);
  });

  it.each(combinations.filter((c) => c.eventAccount === 'fr' && c.profile.stripe_account === 'ae'))(
    'an FR event never touches an AE member: %j',
    (input) => {
      expect(decideSubscriptionEvent(input)).toBe('ignore');
    }
  );

  it.each(combinations.filter((c) => c.eventAccount === 'fr'))(
    'an FR event never switches a member to AE: %j',
    (input) => {
      expect(decideSubscriptionEvent(input)).not.toBe('apply_and_switch_to_ae');
    }
  );

  it.each(combinations.filter((c) => c.eventAccount === 'ae' && c.profile.stripe_account === 'fr'))(
    'an AE event on an FR member either switches her or is ignored: %j',
    (input) => {
      const decision = decideSubscriptionEvent(input);
      expect(decision).not.toBe('apply');
      const activating =
        (input.eventSubStatus === 'active' || input.eventSubStatus === 'trialing') &&
        ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated'].includes(
          input.eventType
        );
      expect(decision).toBe(activating ? 'apply_and_switch_to_ae' : 'ignore');
    }
  );

  it.each(combinations.filter((c) => c.eventAccount === c.profile.stripe_account))(
    'an event from the member own account never switches: %j',
    (input) => {
      expect(decideSubscriptionEvent(input)).not.toBe('apply_and_switch_to_ae');
    }
  );
});

describe('invoiceSubscriptionId', () => {
  it('reads the classic invoice.subscription string', () => {
    expect(invoiceSubscriptionId({ subscription: 'sub_1' })).toBe('sub_1');
  });

  it('reads an expanded invoice.subscription', () => {
    expect(invoiceSubscriptionId({ subscription: { id: 'sub_2' } })).toBe('sub_2');
  });

  it('reads the newer parent.subscription_details shape', () => {
    expect(
      invoiceSubscriptionId({ parent: { subscription_details: { subscription: 'sub_3' } } })
    ).toBe('sub_3');
  });

  it('returns null for a one-off invoice', () => {
    expect(invoiceSubscriptionId({ subscription: null, parent: null })).toBeNull();
  });
});

describe('SEC-1: an email typed at an AE checkout cannot move a paying FR member', () => {
  const aeCreated = (identifiedBy: 'metadata' | 'customer' | 'email', status: string | null) =>
    decideSubscriptionEvent({
      eventAccount: 'ae',
      eventType: 'customer.subscription.created',
      eventSubId: 'sub_ae',
      eventSubStatus: 'active',
      identifiedBy,
      profile: frProfile({ subscription_status: status }),
    });

  it('an active FR member matched by email only stays on FR', () => {
    expect(aeCreated('email', 'active')).toBe('ignore');
  });

  it('a migrated member identified by metadata still switches', () => {
    expect(aeCreated('metadata', 'active')).toBe('apply_and_switch_to_ae');
  });

  it('a migrated member identified by the copied customer still switches', () => {
    expect(aeCreated('customer', 'active')).toBe('apply_and_switch_to_ae');
  });

  it.each(['expired', 'none', null])(
    'F2: a member with no Stripe footprint (%s) who buys on AE by email is left to reconcile, which checks every account',
    (status) => {
      expect(
        decideSubscriptionEvent({
          eventAccount: 'ae',
          eventType: 'customer.subscription.created',
          eventSubId: 'sub_ae',
          eventSubStatus: 'active',
          identifiedBy: 'email',
          profile: frProfile({ subscription_status: status, stripe_subscription_id: null, stripe_customer_id: null }),
        })
      ).toBe('reconcile');
    }
  );

  it('a member whose FR sub may still bill (past_due/unpaid shows as expired) is not moved by an email match', () => {
    expect(aeCreated('email', 'expired')).toBe('ignore');
  });

  it.each(['none', null])(
    'a lapsed FR member (%s) with a stored sub id is left to reconcile, which checks every account',
    (status) => {
      expect(aeCreated('email', status)).toBe('reconcile');
    }
  );

  it('a lapsed member with a stored FR customer but no sub is left to reconcile', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'checkout.session.completed',
        eventSubId: 'sub_ae',
        eventSubStatus: 'active',
        identifiedBy: 'email',
        profile: frProfile({ subscription_status: 'none', stripe_subscription_id: null, stripe_customer_id: 'cus_FR' }),
      })
    ).toBe('reconcile');
  });

  it('an AE member with a live AE sub matched by email is not relinked to another AE sub', () => {
    expect(
      decideSubscriptionEvent({
        eventAccount: 'ae',
        eventType: 'customer.subscription.created',
        eventSubId: 'sub_ae_2',
        eventSubStatus: 'active',
        identifiedBy: 'email',
        profile: aeProfile({ subscription_status: 'active', stripe_customer_id: 'cus_AE' }),
      })
    ).toBe('ignore');
  });

  const aeEmailCases = combinations
    .filter((c) => c.eventAccount === 'ae')
    .flatMap((c) => [null, 'cus_x'].map((cus) => ({ ...c, profile: { ...c.profile, stripe_customer_id: cus } })));

  it.each(
    aeEmailCases.filter(
      (c) =>
        c.profile.stripe_subscription_id !== null &&
        ['active', 'trial', 'expired'].includes(c.profile.subscription_status ?? '')
    )
  )('property: an email-only AE match never writes while the profile shows a live sub: %j', (input) => {
    expect(decideSubscriptionEvent({ ...input, identifiedBy: 'email' })).toBe('ignore');
  });

  it.each(
    aeEmailCases.filter(
      (c) =>
        c.profile.stripe_customer_id !== null ||
        c.profile.stripe_subscription_id !== null ||
        c.profile.subscription_status === 'active' ||
        c.profile.subscription_status === 'trial'
    )
  )('property: an email-only AE match never writes by itself on a profile with a Stripe footprint: %j', (input) => {
    expect(['ignore', 'reconcile']).toContain(decideSubscriptionEvent({ ...input, identifiedBy: 'email' }));
  });

  it.each(aeEmailCases)('property (rule 2): an email-only AE match never writes by itself, footprint or not: %j', (input) => {
    expect(['ignore', 'reconcile']).toContain(decideSubscriptionEvent({ ...input, identifiedBy: 'email' }));
  });

  it.each(combinations.filter((c) => c.eventAccount === 'fr'))(
    'property: the email rule changes nothing for FR events: %j',
    (input) => {
      expect(decideSubscriptionEvent({ ...input, identifiedBy: 'email' })).toBe(decideSubscriptionEvent(input));
    }
  );
});
