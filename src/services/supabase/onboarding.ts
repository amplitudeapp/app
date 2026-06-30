import { getSupabase } from '../../lib/supabase';

const ONBOARDING_IMAGE_KEYS = [
  'onboarding_image_1',
  'onboarding_image_2',
  'onboarding_image_3',
] as const;

// Module-level cache: second call (from onboarding screen) is instant if first call succeeded.
let cachedImages: string[] | null = null;

export function clearOnboardingImageCache(): void {
  cachedImages = null;
}

export async function fetchOnboardingImages(): Promise<string[]> {
  if (cachedImages !== null) return cachedImages;

  const sb = getSupabase();
  if (!sb) return [];

  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000));
    const doFetch = async (): Promise<string[] | null> => {
      const { data, error } = await sb
        .from('app_settings')
        .select('key, value')
        .in('key', [...ONBOARDING_IMAGE_KEYS]);

      if (__DEV__) {
        if (error) console.warn('[onboarding] app_settings query error:', error.message);
        else if (!data?.length) console.warn('[onboarding] app_settings returned no rows for keys:', ONBOARDING_IMAGE_KEYS.join(', '));
        else console.log('[onboarding] app_settings rows fetched:', data.map((r) => r.key).join(', '));
      }

      if (error || !data?.length) return null;

      const map = new Map(data.map((row) => [row.key, row.value]));
      const images = ONBOARDING_IMAGE_KEYS.map((key) => map.get(key)).filter(Boolean) as string[];

      if (__DEV__) console.log('[onboarding] image URLs:', images);

      return images.length > 0 ? images : null;
    };

    const result = (await Promise.race([doFetch(), timeout])) ?? [];
    if (result.length > 0) cachedImages = result;
    return result;
  } catch {
    return [];
  }
}
