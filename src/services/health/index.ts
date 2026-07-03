import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { HealthWorkout } from './types';
import { hasAppleHealthNativeModule, isExpoGo, isNativeIosBuild } from './platform';

export type { HealthWorkout } from './types';
export { hasAppleHealthNativeModule, isExpoGo, isNativeIosBuild } from './platform';

const HEALTH_SYNC_KEY = 'amplitude_health_sync_enabled';
const LAST_SYNC_KEY = 'amplitude_health_last_sync_at';

async function isSyncEnabled(): Promise<boolean> {
  const value = await AsyncStorage.getItem(HEALTH_SYNC_KEY);
  return value === 'true';
}

export const healthService = {
  async isAvailable(): Promise<boolean> {
    if (Platform.OS === 'ios') {
      if (isExpoGo()) return false;
      if (!hasAppleHealthNativeModule()) return false;
      const { isAppleHealthAvailable } = await import('./appleHealth');
      return isAppleHealthAvailable();
    }
    return false;
  },

  async setSyncEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(HEALTH_SYNC_KEY, enabled ? 'true' : 'false');
    if (!enabled) {
      await AsyncStorage.removeItem(LAST_SYNC_KEY);
    }
  },

  async requestPermissions(): Promise<{ granted: boolean; error?: string }> {
    if (Platform.OS !== 'ios') {
      return { granted: false, error: 'ANDROID_NOT_SUPPORTED' };
    }

    const { requestAppleHealthPermissions } = await import('./appleHealth');
    const result = await requestAppleHealthPermissions();
    if (result.granted) {
      await AsyncStorage.setItem(HEALTH_SYNC_KEY, 'true');
    }
    return result;
  },

  async syncWorkout(workout: HealthWorkout): Promise<void> {
    if (!(await isSyncEnabled())) return;

    try {
      if (Platform.OS === 'ios') {
        const { saveAppleHealthWorkout } = await import('./appleHealth');
        await saveAppleHealthWorkout(workout);
        await AsyncStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
      }
    } catch (error) {
      console.warn('[Health] Sync workout failed:', error);
    }
  },

  async getConnectionStatus(): Promise<{
    appleHealthConnected: boolean;
    googleFitConnected: boolean;
    lastSyncAt?: string;
  }> {
    const enabled = await isSyncEnabled();
    const lastSyncAt = (await AsyncStorage.getItem(LAST_SYNC_KEY)) ?? undefined;

    return {
      appleHealthConnected: Platform.OS === 'ios' && enabled,
      googleFitConnected: false,
      lastSyncAt: Platform.OS === 'ios' ? lastSyncAt : undefined,
    };
  },
};
