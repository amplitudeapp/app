import { getSupabase } from '../../lib/supabase';

const ONBOARDING_IMAGE_KEYS = [
  'onboarding_image_1',
  'onboarding_image_2',
  'onboarding_image_3',
] as const;

export async function fetchOnboardingImages(): Promise<string[]> {
  const sb = getSupabase();
  if (!sb) return [];

  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
    const fetch = async (): Promise<string[] | null> => {
      const { data, error } = await sb
        .from('app_settings')
        .select('key, value')
        .in('key', [...ONBOARDING_IMAGE_KEYS]);

      if (error || !data?.length) return null;

      const map = new Map(data.map((row) => [row.key, row.value]));
      const images = ONBOARDING_IMAGE_KEYS.map((key) => map.get(key)).filter(Boolean) as string[];
      return images.length > 0 ? images : null;
    };

    return (await Promise.race([fetch(), timeout])) ?? [];
  } catch {
    return [];
  }
}
