import { getSupabase } from '../../lib/supabase';
import { mapProfile } from '../../lib/mappers';
import { User } from '../../types';

async function ensureProfile(
  userId: string,
  email: string,
  meta?: { firstName?: string; lastName?: string }
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const { data: existing } = await sb
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (existing) return;

  const { error: profileError } = await sb.from('profiles').insert({
    id: userId,
    email,
    first_name: meta?.firstName ?? '',
    last_name: meta?.lastName ?? '',
    subscription_status: 'none',
  });

  if (profileError && profileError.code !== '23505') throw profileError;

  await sb.from('notification_preferences').upsert({ user_id: userId });
}

export const supabaseAuth = {
  ensureProfile,

  async login(email: string, password: string): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Connexion échouée');

    await ensureProfile(data.user.id, data.user.email ?? email, {
      firstName: data.user.user_metadata?.first_name,
      lastName: data.user.user_metadata?.last_name,
    });

    return this.fetchProfile(data.user.id);
  },

  async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { data: authData, error } = await sb.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          first_name: data.firstName,
          last_name: data.lastName,
        },
      },
    });
    if (error) throw error;
    if (!authData.user) throw new Error('Inscription échouée');

    if (!authData.session) {
      throw new Error('EMAIL_CONFIRMATION_REQUIRED');
    }

    await ensureProfile(authData.user.id, data.email, {
      firstName: data.firstName,
      lastName: data.lastName,
    });

    return this.fetchProfile(authData.user.id);
  },

  async logout(): Promise<void> {
    const sb = getSupabase();
    if (!sb) return;
    await sb.auth.signOut();
  },

  async getSessionUser(): Promise<User | null> {
    const sb = getSupabase();
    if (!sb) return null;

    const { data: { session } } = await sb.auth.getSession();
    if (!session?.user) return null;

    try {
      return await this.fetchProfile(session.user.id);
    } catch {
      await ensureProfile(session.user.id, session.user.email ?? '', {
        firstName: session.user.user_metadata?.first_name,
        lastName: session.user.user_metadata?.last_name,
      });
      return this.fetchProfile(session.user.id);
    }
  },

  async fetchProfile(userId: string): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { data, error } = await sb
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('Profil introuvable');

    return mapProfile(data);
  },

  async updateProfile(userId: string, updates: Partial<User>): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { data: { session } } = await sb.auth.getSession();
    await ensureProfile(userId, session?.user?.email ?? '', {
      firstName: session?.user?.user_metadata?.first_name,
      lastName: session?.user?.user_metadata?.last_name,
    });

    const payload: Record<string, unknown> = {};
    if (updates.firstName !== undefined) payload.first_name = updates.firstName;
    if (updates.lastName !== undefined) payload.last_name = updates.lastName;
    if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;
    if (updates.subscriptionStatus !== undefined) payload.subscription_status = updates.subscriptionStatus;
    if (updates.subscriptionExpiresAt !== undefined) payload.subscription_expires_at = updates.subscriptionExpiresAt;
    if (updates.currentProgramId !== undefined) payload.current_program_id = updates.currentProgramId;
    if (updates.onboardingCompleted !== undefined) payload.onboarding_completed = updates.onboardingCompleted;
    if (updates.shareStatsCommunity !== undefined) {
      payload.share_stats_community = updates.shareStatsCommunity;
    }

    const { data, error } = await sb
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('Profil introuvable');

    return mapProfile(data);
  },

  async incrementPremiumPrompt(userId: string): Promise<void> {
    const sb = getSupabase();
    if (!sb) return;

    const { data } = await sb
      .from('profiles')
      .select('premium_prompt_count')
      .eq('id', userId)
      .maybeSingle();

    if (!data) return;

    await sb.from('profiles').update({
      premium_prompt_count: (data.premium_prompt_count ?? 0) + 1,
      last_premium_prompt_at: new Date().toISOString(),
    }).eq('id', userId);
  },

  async updateEmail(userId: string, newEmail: string): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { error } = await sb.auth.updateUser({ email: newEmail.trim() });
    if (error) throw error;

    const { error: profileError } = await sb
      .from('profiles')
      .update({ email: newEmail.trim() })
      .eq('id', userId);

    if (profileError) throw profileError;
    return this.fetchProfile(userId);
  },

  async updatePassword(newPassword: string): Promise<void> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },
};
