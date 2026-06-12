import { SubscriptionPlan } from '../types';

export const PREMIUM_PRICE_MONTHLY = 39;
export const PREMIUM_CURRENCY = 'EUR';
export const PREMIUM_PRODUCT_ID = process.env.EXPO_PUBLIC_PREMIUM_PRODUCT_ID ?? 'amplitude_premium_monthly';

export const PREMIUM_PLAN: SubscriptionPlan = {
  id: 'plan-premium',
  name: 'Amplitude Premium',
  priceMonthly: PREMIUM_PRICE_MONTHLY,
  priceYearly: PREMIUM_PRICE_MONTHLY * 10,
  currency: PREMIUM_CURRENCY,
  trialDays: 0,
  features: [
    'Accès à toutes les méthodes signatures',
    'Cours guidés premium + trainings complémentaires',
    'Suivi de progression & mesures illimitées',
    'Calendrier & rappels personnalisés',
    'Communauté privée',
    'Sync Apple Santé & Google Fit',
  ],
};

export function isPremiumActive(
  status: string | undefined,
  expiresAt?: string | null
): boolean {
  if (status === 'active' || status === 'trial') {
    if (!expiresAt) return true;
    return new Date(expiresAt) > new Date();
  }
  return false;
}
