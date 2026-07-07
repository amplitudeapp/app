import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/ui/Button';
import { spacing, typography, fonts } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { welcomeHeroImage } from '../../src/assets/authImages';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTranslation } from '../../src/context/LocaleContext';

const SHEET_BG = '#0B0B0B';
/** Écran toujours sombre — accent aligné sur la marque */
const WELCOME_ACCENT = '#E3D3A4';
const WELCOME_ACCENT_TEXT = '#0A0A0A';

export default function WelcomeScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Image
        source={welcomeHeroImage}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top center"
      />

      <LinearGradient
        colors={['transparent', 'rgba(11,11,11,0.45)', SHEET_BG]}
        locations={[0, 0.55, 0.92]}
        style={styles.scrim}
      />

      <View
        style={[
          styles.bottomContent,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <Text style={styles.tagline}>{t('welcome.tagline')}</Text>
        <Text style={styles.subtitle}>{t('welcome.subtitle')}</Text>

        <View style={styles.actions}>
          <Button
            title={t('welcome.login')}
            onPress={() => router.push('/(auth)/login')}
            fullWidth
            style={styles.primaryBtn}
            textStyle={styles.primaryBtnText}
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
      justifyContent: 'flex-end',
    },
    scrim: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '65%',
    },
    bottomContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xl,
    },
    tagline: {
      ...typography.display,
      fontFamily: fonts.bold,
      color: '#FFFFFF',
      fontSize: 34,
      lineHeight: 42,
      marginBottom: spacing.md,
    },
    subtitle: {
      ...typography.body,
      color: 'rgba(255,255,255,0.82)',
      lineHeight: 24,
      marginBottom: spacing.xl,
    },
    actions: { gap: spacing.sm },
    primaryBtn: { backgroundColor: WELCOME_ACCENT },
    primaryBtnText: { color: WELCOME_ACCENT_TEXT, fontFamily: 'Satoshi-Bold' },
  });
}
