import React from 'react';
import { ScrollView, Text, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { getPrivacyPolicyContent } from '../src/content/privacyPolicy';
import { spacing, typography, radius } from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';

export default function PrivacyPolicyScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { locale } = useTranslation();
  const content = getPrivacyPolicyContent(locale);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + spacing.xxl,
        paddingHorizontal: spacing.lg,
      }}
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </View>
      </TouchableOpacity>

      <ScreenHeader title={content.title} large />

      <Text style={styles.meta}>{content.lastUpdated}</Text>
      <Text style={styles.intro}>{content.intro}</Text>

      {content.sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <Text style={styles.sectionBody}>{section.body}</Text>
        </View>
      ))}

      <Text style={styles.contact}>{content.contact}</Text>
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    back: { marginBottom: spacing.md },
    backCircle: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    meta: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: spacing.md,
    },
    intro: {
      ...typography.body,
      color: colors.textSecondary,
      lineHeight: 24,
      marginBottom: spacing.xl,
    },
    section: {
      marginBottom: spacing.lg,
      gap: spacing.xs,
    },
    sectionTitle: {
      ...typography.label,
      color: colors.text,
      fontFamily: 'Satoshi-Bold',
    },
    sectionBody: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    contact: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginTop: spacing.md,
      lineHeight: 22,
    },
  });
}
