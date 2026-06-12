import 'react-native-reanimated';
import { Stack } from 'expo-router';
import {
  liquidModalScreenOptions,
  liquidStackScreenOptions,
} from '../src/navigation/screenTransitions';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AuthProvider } from '../src/context/AuthContext';
import { SubscriptionProvider } from '../src/context/SubscriptionContext';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { LocaleProvider } from '../src/context/LocaleContext';
import { PremiumPromptOnLaunch } from '../src/components/subscription/PremiumPromptOnLaunch';
import { useSatoshiFonts } from '../src/hooks/useSatoshiFonts';
import { SupabaseSetupScreen } from '../src/components/config/SupabaseSetupScreen';
import { isSupabaseConfigured } from '../src/lib/config';
import { AppColors, colorsLight } from '../src/theme/colors';

export default function RootLayout() {
  const [fontsLoaded] = useSatoshiFonts();

  if (!fontsLoaded) {
    return (
      <View style={loadingStyles.container}>
        <ActivityIndicator size="large" color={colorsLight.accent} />
      </View>
    );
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
  const { colors, isDark } = useTheme();
  const styles = createLayoutStyles(colors);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AuthProvider>
          <SubscriptionProvider>
            <PremiumPromptOnLaunch />
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
                ...liquidStackScreenOptions,
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="program/[id]" />
              <Stack.Screen name="session/[id]" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="session-log/[id]" options={{ presentation: 'card' }} />
              <Stack.Screen name="subscription" options={liquidModalScreenOptions} />
              <Stack.Screen name="library" />
              <Stack.Screen name="profile" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="community/[userId]" />
              <Stack.Screen name="measure-angle" options={{ presentation: 'fullScreenModal' }} />
            </Stack>
          </SubscriptionProvider>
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

const loadingStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colorsLight.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
