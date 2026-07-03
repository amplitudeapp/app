import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/context/AuthContext';
import { AppLaunchScreen } from '../src/components/ui/AppLaunchScreen';
import { hideNativeSplash } from '../src/lib/appSplash';
import { BRAND_ACCENT } from '../src/theme/brand';

export default function Index() {
  const { isAuthenticated, isLoading, user } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      void hideNativeSplash();
    }
  }, [isLoading]);

  if (isLoading) {
    if (Platform.OS === 'web') return <AppLaunchScreen />;
    return (
      <View style={styles.nativeBootOverlay} pointerEvents="none">
        <ActivityIndicator size="small" color={BRAND_ACCENT} style={styles.nativeBootLoader} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!user?.onboardingCompleted) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  nativeBootOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeBootLoader: {
    marginTop: 80,
  },
});
