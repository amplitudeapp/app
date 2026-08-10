import { isSupabaseConfigured, assertSupabaseConfigured } from '../../lib/config';
import { isValidUuid } from '../../lib/uuid';
import { supabaseAuth } from '../supabase/auth';
import { checkAuthEmail, setupInitialPassword } from '../auth/emailAuth';
import { resetPasswordWithOtp } from '../auth/resetPassword';
import { syncStripeSubscription } from '../auth/syncStripeSubscription';
import { deleteAccount as deleteAccountService } from '../auth/deleteAccount';
import { userDataService } from '../supabase/userData';
import { isSessionRevokedError } from '../auth/deviceSession';
import {
  User,
  SessionLog,
  WorkoutSetLog,
  WorkoutSetLogInput,
  ProgressMeasurement,
  NotificationPreferences,
} from '../../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const USER_KEY = 'amplitude_user';
const LEGACY_KEYS = [
  USER_KEY,
  'amplitude_sessions',
  'amplitude_measurements',
  'amplitude_notif_prefs',
];

async function cacheUser(user: User) {
  if (!isValidUuid(user.id)) return;
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

async function getCachedUser(): Promise<User | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  if (!raw) return null;

  const user = JSON.parse(raw) as User;
  if (!isValidUuid(user.id)) {
    await clearLegacyStorage();
    return null;
  }
  return user;
}

async function clearLegacyStorage(): Promise<void> {
  await AsyncStorage.multiRemove(LEGACY_KEYS);
}

async function resolveAuthUser(): Promise<User | null> {
  try {
    const sessionUser = await supabaseAuth.getSessionUser();
    if (sessionUser) {
      await cacheUser(sessionUser);
      return sessionUser;
    }
    await clearLegacyStorage();
    return null;
  } catch (error) {
    if (isSessionRevokedError(error)) {
      await clearLegacyStorage();
    }
    throw error;
  }
}

export const api = {
  auth: {
    async login(email: string, password: string): Promise<{ user: User }> {
      assertSupabaseConfigured();
      const user = await supabaseAuth.login(email, password);
      await cacheUser(user);
      return { user };
    },

    async logout(): Promise<void> {
      if (isSupabaseConfigured()) await supabaseAuth.logout();
      await clearLegacyStorage();
      await SecureStore.deleteItemAsync('amplitude_auth_token').catch(() => {});
    },

    async getStoredUser(): Promise<User | null> {
      assertSupabaseConfigured();
      return resolveAuthUser();
    },

    async updateUser(updates: Partial<User>, userId?: string): Promise<User> {
      assertSupabaseConfigured();
      const id = userId ?? (await resolveAuthUser())?.id;
      if (!id || !isValidUuid(id)) throw new Error('Not authenticated');

      const user = await supabaseAuth.updateProfile(id, updates);
      await cacheUser(user);
      return user;
    },

    async incrementPremiumPrompt(): Promise<void> {
      const user = await resolveAuthUser();
      if (!user || !isValidUuid(user.id)) return;
      await supabaseAuth.incrementPremiumPrompt(user.id);
    },

    async updateEmail(newEmail: string, userId?: string): Promise<User> {
      assertSupabaseConfigured();
      const id = userId ?? (await resolveAuthUser())?.id;
      if (!id || !isValidUuid(id)) throw new Error('Not authenticated');
      const user = await supabaseAuth.updateEmail(id, newEmail);
      await cacheUser(user);
      return user;
    },

    async updatePassword(newPassword: string): Promise<void> {
      assertSupabaseConfigured();
      const user = await resolveAuthUser();
      if (!user) throw new Error('Not authenticated');
      await supabaseAuth.updatePassword(newPassword);
    },

    async requestPasswordReset(email: string): Promise<void> {
      assertSupabaseConfigured();
      await supabaseAuth.requestPasswordReset(email);
    },

    async verifyRecoveryOtp(email: string, token: string): Promise<void> {
      assertSupabaseConfigured();
      await supabaseAuth.verifyRecoveryOtp(email, token);
    },

    async completePasswordResetWithOtp(
      email: string,
      token: string,
      newPassword: string
    ): Promise<void> {
      assertSupabaseConfigured();
      await resetPasswordWithOtp(email, token, newPassword);
    },

    async syncStripeSubscription(sessionId?: string) {
      assertSupabaseConfigured();
      return syncStripeSubscription(sessionId);
    },

    async deleteAccount(): Promise<void> {
      assertSupabaseConfigured();
      await deleteAccountService();
      await clearLegacyStorage();
      await SecureStore.deleteItemAsync('amplitude_auth_token').catch(() => {});
    },

    checkAuthEmail,
    setupInitialPassword,
  },

  sessions: {
    async getLogs(userId?: string): Promise<SessionLog[]> {
      const id = userId ?? (await api.auth.getStoredUser())?.id;
      if (!id || !isValidUuid(id)) return [];
      return userDataService.getSessionLogs(id);
    },

    async getLogById(sessionLogId: string): Promise<SessionLog | null> {
      const id = (await api.auth.getStoredUser())?.id;
      if (!id || !isValidUuid(id)) return null;
      return userDataService.getSessionLogById(id, sessionLogId);
    },

    async getLastWorkoutSetsForVideo(videoId: string): Promise<WorkoutSetLog[]> {
      const id = (await api.auth.getStoredUser())?.id;
      if (!id || !isValidUuid(id)) return [];
      return userDataService.getLastWorkoutSetsForVideo(id, videoId);
    },

    async logSession(log: Omit<SessionLog, 'id'>): Promise<SessionLog> {
      return userDataService.logSession(log);
    },

    async logSessionWithWorkoutSets(
      log: Omit<SessionLog, 'id' | 'workoutSets'>,
      sets: WorkoutSetLogInput[]
    ): Promise<SessionLog> {
      return userDataService.logSessionWithWorkoutSets(log, sets);
    },

    getScheduled: userDataService.getScheduledSessions.bind(userDataService),
    schedule: userDataService.scheduleSession.bind(userDataService),
    deleteScheduled: userDataService.deleteScheduledSession.bind(userDataService),
    completeScheduled: userDataService.completeScheduledSession.bind(userDataService),
  },

  progress: {
    async getMeasurements(userId?: string): Promise<ProgressMeasurement[]> {
      const id = userId ?? (await api.auth.getStoredUser())?.id;
      if (!id || !isValidUuid(id)) return [];
      return userDataService.getMeasurements(id);
    },

    async addMeasurement(
      data: Omit<ProgressMeasurement, 'id' | 'userId'>
    ): Promise<ProgressMeasurement> {
      const user = await api.auth.getStoredUser();
      if (!user) throw new Error('Not authenticated');
      return userDataService.addMeasurement(user.id, data);
    },

    async deleteMeasurement(measurementId: string): Promise<void> {
      const user = await api.auth.getStoredUser();
      if (!user) throw new Error('Not authenticated');
      return userDataService.deleteMeasurement(user.id, measurementId);
    },
  },

  community: {
    getPosts: userDataService.getCommunityPosts.bind(userDataService),
    createPost: userDataService.createPost.bind(userDataService),
    deletePost: userDataService.deletePost.bind(userDataService),
    findPostForMeasurement: userDataService.findPostForMeasurement.bind(userDataService),
    toggleLike: userDataService.toggleLike.bind(userDataService),
    getPostComments: userDataService.getPostComments.bind(userDataService),
    addComment: userDataService.addComment.bind(userDataService),
    getMemberProfile: userDataService.getCommunityMemberProfile.bind(userDataService),
    getMemberStats: userDataService.getSharedProgressMeasurements.bind(userDataService),
  },

  notifications: {
    async getPreferences(): Promise<NotificationPreferences> {
      const user = await api.auth.getStoredUser();
      if (!user) throw new Error('Not authenticated');
      return userDataService.getNotificationPreferences(user.id);
    },

    async savePreferences(prefs: NotificationPreferences, userId?: string): Promise<void> {
      const id = userId ?? (await api.auth.getStoredUser())?.id;
      if (!id) throw new Error('Not authenticated');
      return userDataService.saveNotificationPreferences(id, prefs);
    },
  },
};
