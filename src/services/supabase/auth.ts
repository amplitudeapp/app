import { getSupabase } from '../../lib/supabase';
import { ACCOUNT_ALREADY_EXISTS } from '../../lib/authAccountExists';
import { PASSWORD_RESET_REDIRECT } from '../../lib/authDeepLink';
import { mapProfile, mapUserFromAuthSignup } from '../../lib/mappers';
import { AUTH_REQUEST_TIMEOUT_MS, withTimeout } from '../../lib/asyncTimeout';
import { User, SubscriptionBilling } from '../../types';
import { claimDeviceSession, ensureDeviceSession, isSessionRevokedError } from '../auth/deviceSession';
import {
  registerAppUserViaEdge,
  signInAfterRegister,
} from '../auth/registerAppUser';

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

    const { data, error } = await withTimeout(
      sb.auth.signInWithPassword({ email, password }),
      AUTH_REQUEST_TIMEOUT_MS
    );
    if (error) throw error;
    if (!data.user) throw new Error('Connexion échouée');

    const userId = data.user.id;
    const userEmail = data.user.email ?? email;
    const meta = {
      firstName: data.user.user_metadata?.first_name,
      lastName: data.user.user_metadata?.last_name,
    };

    // Fetch profile and claim device session in parallel.
    // If profile is missing (edge case), create it then retry.
    const [user] = await Promise.all([
      this.fetchProfile(userId).catch(async () => {
        await ensureProfile(userId, userEmail, meta);
        return this.fetchProfile(userId);
      }),
      claimDeviceSession().catch((deviceError) => {
        if (__DEV__) console.warn('[auth] claimDeviceSession skipped:', deviceError);
      }),
    ]);

    return user;
  },

  async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }): Promise<User> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const normalizedEmail = data.email.trim().toLowerCase();
    let authUserId: string | null = null;

    try {
      const createdViaEdge = await registerAppUserViaEdge(sb, data);
      if (createdViaEdge) {
        const { data: signInData, error: signInError } = await signInAfterRegister(
          sb,
          normalizedEmail,
          data.password
        );
        if (signInError) throw signInError;
        if (!signInData.user) throw new Error('Inscription échouée');
        authUserId = signInData.user.id;
      }
    } catch (edgeError) {
      if ((edgeError as Error).message === ACCOUNT_ALREADY_EXISTS) throw edgeError;
      if (__DEV__) console.warn('[auth] register-app-user skipped:', edgeError);
    }

    if (!authUserId) {
      const { data: authData, error } = await withTimeout(
        sb.auth.signUp({
          email: normalizedEmail,
          password: data.password,
          options: {
            data: {
              first_name: data.firstName,
              last_name: data.lastName,
            },
          },
        }),
        AUTH_REQUEST_TIMEOUT_MS
      );

      if (error) {
        const msg = error.message?.toLowerCase() ?? '';
        const code = (error as { code?: string }).code?.toLowerCase() ?? '';
        if (
          code === 'user_already_exists' ||
          msg.includes('already registered') ||
          msg.includes('invalid login credentials')
        ) {
          throw new Error(ACCOUNT_ALREADY_EXISTS);
        }
        throw error;
      }

      if (!authData.user) throw new Error('Inscription échouée');

      if (!authData.session) {
        const identities = authData.user.identities ?? [];
        if (identities.length === 0) {
          throw new Error(ACCOUNT_ALREADY_EXISTS);
        }
        throw new Error('EMAIL_CONFIRMATION_REQUIRED');
      }

      authUserId = authData.user.id;
    }

    void sb
      .from('profiles')
      .update({ password_set_at: new Date().toISOString() })
      .eq('id', authUserId)
      .then(({ error: passwordSetError }) => {
        if (passwordSetError && __DEV__) {
          console.warn('[auth] password_set_at update skipped:', passwordSetError.message);
        }
      });

    void claimDeviceSession().catch((deviceError) => {
      if (__DEV__) console.warn('[auth] claimDeviceSession skipped:', deviceError);
    });

    return mapUserFromAuthSignup(authUserId, normalizedEmail, data.firstName, data.lastName);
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
      await ensureDeviceSession(session.user.id);
      return await this.fetchProfile(session.user.id);
    } catch (error) {
      if (isSessionRevokedError(error)) {
        throw error;
      }
      try {
        await ensureProfile(session.user.id, session.user.email ?? '', {
          firstName: session.user.user_metadata?.first_name,
          lastName: session.user.user_metadata?.last_name,
        });
        await ensureDeviceSession(session.user.id);
        return this.fetchProfile(session.user.id);
      } catch (innerError) {
        if (isSessionRevokedError(innerError)) {
          throw innerError;
        }
        return null;
      }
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

    const user = mapProfile(data);
    return this.enrichSubscriptionOffer(user);
  },

  async enrichSubscriptionOffer(user: User): Promise<User> {
    if (user.subscriptionStatus === 'none' && !user.subscriptionPlan) {
      return user;
    }

    const sb = getSupabase();
    if (!sb) return user;

    const { data: subscription } = await sb
      .from('subscriptions')
      .select('product_id, stripe_products(name, billing_type)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const linkedProduct = subscription?.stripe_products as
      | { name: string; billing_type: SubscriptionBilling }
      | { name: string; billing_type: SubscriptionBilling }[]
      | null;

    const productFromJoin = Array.isArray(linkedProduct) ? linkedProduct[0] : linkedProduct;

    if (productFromJoin?.name) {
      return {
        ...user,
        subscriptionProductName: productFromJoin.name,
        subscriptionBilling: productFromJoin.billing_type ?? undefined,
      };
    }

    if (subscription?.product_id) {
      const { data: product } = await sb
        .from('stripe_products')
        .select('name, billing_type')
        .eq('stripe_product_id', subscription.product_id)
        .maybeSingle();

      if (product?.name) {
        return {
          ...user,
          subscriptionProductName: product.name,
          subscriptionBilling: (product.billing_type as SubscriptionBilling) ?? undefined,
        };
      }
    }

    if (user.subscriptionPlan) {
      return {
        ...user,
        subscriptionBilling:
          user.subscriptionPlan === 'lifetime'
            ? 'lifetime'
            : user.subscriptionPlan === 'monthly'
              ? 'monthly'
              : user.subscriptionPlan === 'annual'
                ? 'annual'
                : undefined,
      };
    }

    return user;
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
    if (updates.currentProgramId !== undefined) {
      payload.current_program_id = updates.currentProgramId;
    }
    if (updates.activeProgramIds !== undefined) {
      payload.active_program_ids = updates.activeProgramIds;
    }
    if (updates.onboardingCompleted !== undefined) payload.onboarding_completed = updates.onboardingCompleted;
    if (updates.shareStatsCommunity !== undefined) {
      payload.share_stats_community = updates.shareStatsCommunity;
    }
    if (updates.experienceLevel !== undefined) {
      payload.experience_level = updates.experienceLevel;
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

  async requestPasswordReset(email: string): Promise<void> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: PASSWORD_RESET_REDIRECT,
    });
    if (error) throw error;
  },

  async updatePassword(newPassword: string): Promise<void> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase non configuré');

    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;

    const { data: { session } } = await sb.auth.getSession();
    if (session?.user?.id) {
      await sb
        .from('profiles')
        .update({ password_set_at: new Date().toISOString() })
        .eq('id', session.user.id);
    }
  },
};
