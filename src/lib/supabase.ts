import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config, isSupabaseConfigured } from './config';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'implicit',
      },
    });
  }
  return client;
}

export type DatabaseProfile = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  subscription_status: 'trial' | 'active' | 'expired' | 'none';
  subscription_expires_at: string | null;
  subscription_plan: string | null;
  current_program_id: string | null;
  active_program_ids: string[] | null;
  onboarding_completed: boolean;
  share_stats_community: boolean;
  experience_level: 'beginner' | 'intermediate' | 'expert' | null;
  premium_prompt_count: number;
  last_premium_prompt_at: string | null;
  created_at: string;
};

export type DatabaseMethod = {
  id: string;
  title: string;
  subtitle: string | null;
  goal: string;
  description: string | null;
  cover_image_url: string | null;
  tagline: string | null;
  status: 'draft' | 'published';
  /** Absent des anciennes lignes tant que la migration 041 n'est pas passée. */
  tracks_progress?: boolean | null;
  sort_order: number;
};

export type DatabaseProgram = {
  id: string;
  method_id: string | null;
  title: string;
  subtitle?: string | null;
  goal?: string;
  description?: string | null;
  duration_weeks: number;
  cover_image_url?: string | null;
  tagline?: string | null;
  signature_session_id: string | null;
  signature_session_ids: string[] | null;
  complementary_session_ids: string[] | null;
  mobility_session_ids: string[] | null;
  session_section_order?: string[] | null;
  sort_order: number;
  updated_at: string;
};

export type DatabaseVideo = {
  id: string;
  program_id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  requires_equipment?: boolean;
  level?: string | null;
  recommended_weeks?: number | null;
  thumbnail_url: string | null;
  vimeo_video_id: string;
  vimeo_hash: string | null;
  type: 'signature' | 'complementary' | 'mobility';
  week_number: number;
  order_in_week: number;
  status: 'draft' | 'published' | 'archived';
  published_at: string | null;
  updated_at: string;
};
