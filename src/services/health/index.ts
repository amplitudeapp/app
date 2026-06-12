import { Platform } from 'react-native';

export interface HealthWorkout {
  type: 'flexibility';
  durationMinutes: number;
  calories?: number;
  startDate: Date;
  endDate: Date;
}

export const healthService = {
  async isAvailable(): Promise<boolean> {
    return Platform.OS === 'ios' || Platform.OS === 'android';
  },

  async requestPermissions(): Promise<boolean> {
    // TODO: intégrer react-native-health (iOS) et react-native-google-fit (Android)
    await new Promise((r) => setTimeout(r, 500));
    return true;
  },

  async syncWorkout(workout: HealthWorkout): Promise<void> {
    // TODO: écrire la séance dans Apple Santé / Google Fit
    console.log('[Health] Sync workout:', workout);
  },

  async getConnectionStatus(): Promise<{
    appleHealthConnected: boolean;
    googleFitConnected: boolean;
    lastSyncAt?: string;
  }> {
    return {
      appleHealthConnected: Platform.OS === 'ios',
      googleFitConnected: Platform.OS === 'android',
      lastSyncAt: new Date().toISOString(),
    };
  },
};
