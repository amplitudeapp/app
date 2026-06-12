import React from 'react';
import { View, Text, StyleSheet, ImageBackground } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/ui/Button';
import { spacing, typography, radius } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { welcomeHeroImage } from '../../src/assets/authImages';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTranslation } from '../../src/context/LocaleContext';

const SHEET_OVERLAP = radius.xl;
const SHEET_BG = '#0B0B0B';

export default function WelcomeScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <ImageBackground
        source={welcomeHeroImage}
        style={styles.hero}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />

      <View
        style={[
          styles.bottomSheet,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <Text style={styles.tagline}>{t('welcome.tagline')}</Text>
        <Text style={styles.subtitle}>{t('welcome.subtitle')}</Text>

        <View style={styles.actions}>
          <Button
            title={t('welcome.start')}
            onPress={() => router.push('/(auth)/register')}
            fullWidth
            style={styles.primaryBtn}
            textStyle={styles.primaryBtnText}
          />
          <Button
            title={t('welcome.login')}
            variant="outline"
            onPress={() => router.push('/(auth)/login')}
            fullWidth
            style={styles.secondaryBtn}
            textStyle={styles.secondaryBtnText}
          />
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: SHEET_BG,
    },
    hero: {
      flex: 1,
      width: '100%',
    },
    bottomSheet: {
      marginTop: -SHEET_OVERLAP,
      backgroundColor: SHEET_BG,
      borderTopLeftRadius: SHEET_OVERLAP,
      borderTopRightRadius: SHEET_OVERLAP,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xl,
    },
    tagline: {
      ...typography.display,
      color: '#FFFFFF',
      fontSize: 34,
      lineHeight: 42,
      marginBottom: spacing.md,
    },
    subtitle: {
      ...typography.body,
      color: 'rgba(255,255,255,0.75)',
      lineHeight: 24,
      marginBottom: spacing.xl,
    },
    actions: { gap: spacing.sm },
    primaryBtn: { backgroundColor: colors.accent },
    primaryBtnText: { color: '#0A0A0A' },
    secondaryBtn: {
      borderColor: 'rgba(255,255,255,0.25)',
      backgroundColor: 'transparent',
    },
    secondaryBtnText: { color: '#FFFFFF' },
  });
}
