import { Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

let splashPrevented = false;

export function keepNativeSplashVisible() {
  if (splashPrevented || Platform.OS === 'web') return;
  splashPrevented = true;
  void SplashScreen.preventAutoHideAsync().catch(() => {});
}

export async function hideNativeSplash() {
  if (Platform.OS === 'web') return;
  await SplashScreen.hideAsync().catch(() => {});
}
