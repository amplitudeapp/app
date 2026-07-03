import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { AnimatedSelect } from './AnimatedSelect';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
  accent?: boolean;
}

export function Card({ children, style, elevated = false, accent = false }: CardProps) {
  const styles = useThemedStyles(createStyles);

  return (
    <View
      style={[styles.card, elevated && styles.elevated, accent && styles.accent, style]}
    >
      {children}
    </View>
  );
}

interface BadgeProps {
  label: string;
  variant?: 'default' | 'accent' | 'success' | 'coral';
}

export function Badge({ label, variant = 'default' }: BadgeProps) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.badge, styles[`badge_${variant}`]]}>
      <Text style={[styles.badgeText, styles[`badgeText_${variant}`]]}>{label}</Text>
    </View>
  );
}

interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
}

export function Chip({ label, active = false, onPress }: ChipProps) {
  const styles = useThemedStyles(createStyles);
  const content = (
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  );

  if (onPress) {
    return (
      <AnimatedSelect
        onPress={onPress}
        selected={active}
        selectionPop={false}
        style={styles.chip}
        selectedStyle={styles.chipActive}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        {content}
      </AnimatedSelect>
    );
  }

  return <View style={[styles.chip, active && styles.chipActive]}>{content}</View>;
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    elevated: {
      backgroundColor: colors.surfaceElevated,
      ...shadows.md,
    },
    accent: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    badge: {
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.full,
      alignSelf: 'flex-start',
    },
    badge_default: { backgroundColor: colors.surfaceMuted },
    badge_accent: { backgroundColor: colors.accentSubtle },
    badge_success: { backgroundColor: colors.successMuted },
    badge_coral: { backgroundColor: colors.coralSubtle },
    badgeText: {
      ...typography.caption,
      fontSize: 11,
      letterSpacing: 0.2,
      textTransform: 'none',
    },
    badgeText_default: { color: colors.textSecondary },
    badgeText_accent: { color: colors.accentText },
    badgeText_success: { color: colors.success },
    badgeText_coral: { color: colors.coral },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    chipActive: {
      backgroundColor: colors.accentSubtle,
      borderColor: colors.accentText,
    },
    chipText: {
      ...typography.label,
      fontSize: 14,
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.accentText,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
