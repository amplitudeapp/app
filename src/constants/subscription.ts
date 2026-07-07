export const SUBSCRIPTION_OFFERS = [
  { id: 'amplitude', name: 'Amplitude', billing: 'annual' as const },
  { id: 'pro', name: 'Amplitude Pro', billing: 'annual' as const },
  { id: 'max', name: 'Amplitude Max', billing: 'lifetime' as const },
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
