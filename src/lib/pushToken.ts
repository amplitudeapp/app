import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { getSupabase } from './supabase';
import { isSupabaseConfigured } from './config';

export async function syncPushTokenRegistration(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || !isSupabaseConfigured()) return false;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return false;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

  if (!projectId) {
    console.warn('[Push] Missing EAS projectId');
    return false;
  }

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
  const token = tokenData.data;

  const { data: sessionData } = await sb.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) return false;

  const { error } = await sb.functions.invoke('register-push-token', {
    body: {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : null,
    },
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (error) {
    console.warn('[Push] register-push-token failed:', error.message);
    return false;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Amplitude',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  return true;
}
