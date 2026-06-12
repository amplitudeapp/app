export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '',
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '',
  premiumProductId: process.env.EXPO_PUBLIC_PREMIUM_PRODUCT_ID ?? 'amplitude_premium_monthly',
};

const PLACEHOLDER_URL = 'votre-projet.supabase.co';
const PLACEHOLDER_KEY = 'votre-anon-key';

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseAnonKey } = config;
  if (!supabaseUrl || !supabaseAnonKey) return false;
  if (supabaseUrl.includes(PLACEHOLDER_URL)) return false;
  if (supabaseAnonKey === PLACEHOLDER_KEY) return false;
  return true;
}

export function getSupabaseSetupMessage(): string {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return 'Créez un fichier .env à la racine du projet (copie de .env.example) et renseignez vos clés Supabase.';
  }
  return 'Remplacez les valeurs placeholder dans .env par votre URL et clé anon Supabase, puis redémarrez Expo.';
}

export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new Error(getSupabaseSetupMessage());
  }
}

export function isRevenueCatConfigured(): boolean {
  return Boolean(config.revenueCatIosKey || config.revenueCatAndroidKey);
}
