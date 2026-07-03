import { SUBSCRIPTION_OFFERS } from '../constants/subscription';
import type { User } from '../types';

export type SubscriptionBilling = 'monthly' | 'annual' | 'lifetime';

function normalizePlanKey(value: string): string {
  return value.trim().toLowerCase();
}

function offerFromName(name: string) {
  const key = normalizePlanKey(name);
  const exact = SUBSCRIPTION_OFFERS.find((offer) => normalizePlanKey(offer.name) === key);
  if (exact) return exact;

  if (key.includes('max')) {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.id === 'max') ?? null;
  }
  if (key.includes('pro')) {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.id === 'pro') ?? null;
  }
  if (key.includes('amplitude')) {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.id === 'amplitude') ?? null;
  }

  return null;
}

function offerFromBilling(billing?: string | null) {
  if (billing === 'lifetime') {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.billing === 'lifetime') ?? null;
  }
  if (billing === 'annual' || billing === 'monthly') {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.id === 'amplitude') ?? null;
  }
  return null;
}

export function resolveSubscriptionOfferName(
  productName?: string | null,
  billing?: string | null,
  plan?: string | null
): string | null {
  if (productName?.trim()) {
    const matched = offerFromName(productName);
    return matched?.name ?? productName.trim();
  }

  const fromBilling = offerFromBilling(billing ?? plan);
  if (fromBilling) return fromBilling.name;

  if (plan === 'lifetime') {
    return SUBSCRIPTION_OFFERS.find((offer) => offer.billing === 'lifetime')?.name ?? 'Amplitude Max';
  }

  return null;
}

export function getSubscriptionOfferLabel(
  user: Pick<User, 'subscriptionProductName' | 'subscriptionBilling' | 'subscriptionPlan'>,
  fallback = 'Premium'
): string {
  return (
    resolveSubscriptionOfferName(
      user.subscriptionProductName,
      user.subscriptionBilling,
      user.subscriptionPlan
    ) ?? fallback
  );
}

export function getSubscriptionOfferId(
  user: Pick<User, 'subscriptionProductName' | 'subscriptionBilling' | 'subscriptionPlan'>
): string | null {
  const name = resolveSubscriptionOfferName(
    user.subscriptionProductName,
    user.subscriptionBilling,
    user.subscriptionPlan
  );
  if (!name) return null;

  const matched = offerFromName(name);
  if (matched) return matched.id;

  if (user.subscriptionBilling === 'lifetime' || user.subscriptionPlan === 'lifetime') {
    return 'max';
  }

  return null;
}
