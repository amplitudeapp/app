const PREMIUM_ENTRY_PRICE_ANNUAL = 298;
const PREMIUM_PRO_PRICE_ANNUAL = 498;
const PREMIUM_MAX_PRICE_LIFETIME = 998;

export const PREMIUM_SUBSCRIBE_URL =
  process.env.EXPO_PUBLIC_PREMIUM_SUBSCRIBE_URL ?? 'https://www.amplitudeapp.fr';

export const SUBSCRIPTION_OFFERS = [
  { id: 'amplitude', name: 'Amplitude', price: PREMIUM_ENTRY_PRICE_ANNUAL, billing: 'annual' as const },
  { id: 'pro', name: 'Amplitude Pro', price: PREMIUM_PRO_PRICE_ANNUAL, billing: 'annual' as const },
  { id: 'max', name: 'Amplitude Max', price: PREMIUM_MAX_PRICE_LIFETIME, billing: 'lifetime' as const },
] as const;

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
