import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ImageBackground,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/ui/Button';
import { useAuth } from '../../src/context/AuthContext';
import { getAuthErrorMessage } from '../../src/lib/authErrors';
import { getOnboardingSteps } from '../../src/i18n';
import { spacing, typography } from '../../src/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const STEP_IMAGES = [
  'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=1200&q=80',
  'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=1200&q=80',
  'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50e?w=1200&q=80',
] as const;

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, locale } = useTranslation();
  const { updateUser, user } = useAuth();
  const [step, setStep] = useState(0);
  const [finishing, setFinishing] = useState(false);

  const steps = useMemo(() => getOnboardingSteps(locale), [locale]);
  const current = { ...steps[step], image: STEP_IMAGES[step] };
  const isLast = step === steps.length - 1;

  const finishOnboarding = async () => {
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }
    setFinishing(true);
    try {
      await updateUser({ onboardingCompleted: true });
      router.replace('/(tabs)');
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setFinishing(false);
    }
  };

  const handleSkip = () => {
    finishOnboarding();
  };

  const handleNext = () => {
    if (isLast) {
      finishOnboarding();
      return;
    }
    setStep((s) => s + 1);
  };

  return (
    <View style={styles.root}>
      <ImageBackground
        source={{ uri: current.image }}
        style={styles.background}
        accessibilityIgnoresInvertColors
      >
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.92)']}
          locations={[0.35, 0.65, 1]}
          style={StyleSheet.absoluteFill}
        />
      </ImageBackground>

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.dots}>
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === step && styles.dotActive,
                { backgroundColor: i <= step ? colors.accent : 'rgba(255,255,255,0.35)' },
              ]}
            />
          ))}
        </View>
        <TouchableOpacity
          onPress={handleSkip}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('onboarding.skip')}
        >
          <Text style={styles.skip}>{t('onboarding.skip')}</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.description}>{current.description}</Text>
        <Button
          title={isLast ? t('onboarding.discoverApp') : t('onboarding.next')}
          onPress={handleNext}
          loading={finishing}
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: SCREEN_HEIGHT,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    zIndex: 2,
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.xs,
    flex: 1,
  },
  dot: {
    width: 28,
    height: 4,
    borderRadius: 2,
  },
  dotActive: {
    width: 40,
  },
  skip: {
    ...typography.label,
    color: '#FFFFFF',
    fontSize: 15,
    opacity: 0.9,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    zIndex: 2,
  },
  title: {
    ...typography.display,
    color: '#FFFFFF',
    fontSize: 32,
    marginBottom: spacing.md,
  },
  description: {
    ...typography.body,
    color: 'rgba(255, 255, 255, 0.88)',
    lineHeight: 26,
    marginBottom: spacing.xl,
  },
});
