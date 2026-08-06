import 'react-native-reanimated';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { liquidStackScreenOptions } from '../src/navigation/screenTransitions';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { AppLaunchScreen } from '../src/components/ui/AppLaunchScreen';
import { AuthProvider } from '../src/context/AuthContext';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { LocaleProvider } from '../src/context/LocaleContext';
import { AccessGate } from '../src/components/access/AccessGate';
import { PaymentDeepLinkHandler } from '../src/components/auth/PaymentDeepLinkHandler';
import { PushNotificationsRegistrar } from '../src/components/notifications/PushNotificationsRegistrar';
import {
  AndroidKeyboardToolbar,
} from '../src/components/ui/KeyboardDismissToolbar';
import { useSatoshiFonts } from '../src/hooks/useSatoshiFonts';
import { SupabaseSetupScreen } from '../src/components/config/SupabaseSetupScreen';
import { isSupabaseConfigured } from '../src/lib/config';
import { hideNativeSplash, keepNativeSplashVisible } from '../src/lib/appSplash';
import { AppColors } from '../src/theme/colors';

keepNativeSplashVisible();

export default function RootLayout() {
  const [fontsLoaded] = useSatoshiFonts();

  useEffect(() => {
    if (fontsLoaded && !isSupabaseConfigured()) {
      void hideNativeSplash();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return Platform.OS === 'web' ? <AppLaunchScreen /> : null;
  }

  if (!isSupabaseConfigured()) {
    return (
      <ThemeProvider>
        <LocaleProvider>
          <SafeAreaProvider>
            <SupabaseSetupScreen />
          </SafeAreaProvider>
        </LocaleProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <LocaleProvider>
        <AppShell />
      </LocaleProvider>
    </ThemeProvider>
  );
}

function AppShell() {
  const { colors } = useTheme();
  const styles = createLayoutStyles(colors);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AuthProvider>
          <PaymentDeepLinkHandler />
          <AccessGate>
            <PushNotificationsRegistrar />
            <AndroidKeyboardToolbar />
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
                ...liquidStackScreenOptions,
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" options={{ gestureEnabled: false }} />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="program/[id]" />
              <Stack.Screen name="session/[id]" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="session-log/[id]" options={{ presentation: 'card' }} />
              <Stack.Screen name="reset-password" />
              <Stack.Screen name="payment-success" />
              <Stack.Screen name="library" />
              <Stack.Screen name="compare-photos" />
              <Stack.Screen name="profile" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="privacy-policy" />
              <Stack.Screen name="community/[userId]" />
              <Stack.Screen name="measure-angle" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="app-preview" />
            </Stack>
          </AccessGate>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function createLayoutStyles(colors: AppColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
  });
}
