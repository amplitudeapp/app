import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../ui/Button';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type WorkoutCongratsScreenProps = {
  sessionTitle: string;
  exerciseCount: number;
  elapsedSeconds: number;
  saving: boolean;
  onFinish: () => void;
};

export function WorkoutCongratsScreen({
  sessionTitle,
  exerciseCount,
  elapsedSeconds,
  saving,
  onFinish,
}: WorkoutCongratsScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.iconWrap}>
        <Ionicons name="checkmark-circle" size={72} color={colors.success} />
      </View>

      <Text style={styles.title}>{t('workout.congratsTitle')}</Text>
      <Text style={styles.subtitle}>{t('workout.congratsSubtitle')}</Text>
      <Text style={styles.sessionTitle} numberOfLines={2}>
        {sessionTitle}
      </Text>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{formatTime(elapsedSeconds)}</Text>
          <Text style={styles.statLabel}>{t('workout.duration')}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>{exerciseCount}</Text>
          <Text style={styles.statLabel}>{t('workout.exercises')}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        {saving ? (
          <ActivityIndicator size="large" color={colors.accentText} />
        ) : (
          <Button title={t('workout.finish')} onPress={onFinish} fullWidth />
        )}
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrap: {
      marginBottom: spacing.lg,
    },
    title: {
      ...typography.display,
      color: colors.text,
      fontSize: 32,
      textAlign: 'center',
    },
    subtitle: {
      ...typography.body,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.sm,
      lineHeight: 24,
    },
    sessionTitle: {
      ...typography.label,
      color: colors.accentText,
      textAlign: 'center',
      marginTop: spacing.md,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: spacing.xl,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.xl,
      gap: spacing.lg,
      ...shadows.sm,
    },
    stat: {
      alignItems: 'center',
      minWidth: 80,
    },
    statValue: {
      ...typography.h2,
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    statLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    statDivider: {
      width: 1,
      height: 40,
      backgroundColor: colors.borderSubtle,
    },
    footer: {
      marginTop: spacing.xxl,
      width: '100%',
      minHeight: 52,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
