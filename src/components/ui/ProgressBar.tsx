import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';

interface ProgressBarProps {
  progress: number;
  height?: number;
  showLabel?: boolean;
  variant?: 'default' | 'accent';
}

export function ProgressBar({
  progress,
  height = 8,
  showLabel = false,
  variant = 'accent',
}: ProgressBarProps) {
  const styles = useThemedStyles(createStyles);
  const clamped = Math.min(1, Math.max(0, progress));
  const percent = Math.round(clamped * 100);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      {showLabel && (
        <Text style={styles.label}>{percent}%</Text>
      )}
      <View style={[styles.track, { height, borderRadius: height / 2 }]}>
        <View
          style={[
            styles.fill,
            variant === 'accent' && styles.fillAccent,
            { width: `${percent}%`, height, borderRadius: height / 2 },
          ]}
        />
      </View>
    </View>
  );
}

interface RingProgressProps {
  progress: number;
  size?: number;
  stroke?: number;
}

export function RingProgress({ progress, size = 64, stroke = 6 }: RingProgressProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const clamped = Math.min(1, Math.max(0, progress));
  const inner = size - stroke * 2;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: colors.surfaceMuted,
          position: 'absolute',
        }}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: colors.accentText,
          borderTopColor: clamped > 0.25 ? colors.accentText : 'transparent',
          borderRightColor: clamped > 0.5 ? colors.accentText : 'transparent',
          borderBottomColor: clamped > 0.75 ? colors.accentText : 'transparent',
          borderLeftColor: clamped > 0 ? colors.accentText : 'transparent',
          position: 'absolute',
          transform: [{ rotate: '-90deg' }],
        }}
      />
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={styles.ringText}>{Math.round(clamped * 100)}%</Text>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    label: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
      textAlign: 'right',
    },
    track: {
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    fill: {
      backgroundColor: colors.textMuted,
    },
    fillAccent: {
      backgroundColor: colors.accentText,
    },
    ringText: {
      ...typography.label,
      fontSize: 13,
      color: colors.text,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
