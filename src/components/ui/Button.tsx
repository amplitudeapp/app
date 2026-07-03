import React from 'react';
import {
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AnimatedSelect } from './AnimatedSelect';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'coral';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'md' | 'lg';
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  fullWidth = false,
  size = 'lg',
  style,
  textStyle,
}: ButtonProps) {
  const styles = useThemedStyles(createStyles);
  const { colors, shadows } = useTheme();
  const isDisabled = disabled || loading;

  return (
    <AnimatedSelect
      selected={false}
      selectionHaptic={false}
      pressScale={0.97}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        styles[variant],
        size === 'md' && styles.md,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        variant === 'primary' && shadows.accent,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={
            variant === 'primary'
              ? colors.buttonPrimaryText
              : variant === 'secondary'
                ? colors.buttonSecondaryText
                : variant === 'ghost'
                  ? colors.buttonTertiaryText
                  : colors.accentText
          }
        />
      ) : (
        <Text style={[styles.text, styles[`${variant}Text`], textStyle]}>{title}</Text>
      )}
    </AnimatedSelect>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    base: {
      paddingVertical: spacing.md + 2,
      paddingHorizontal: spacing.xl,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 56,
    },
    md: {
      minHeight: 48,
      paddingVertical: spacing.sm + 4,
      paddingHorizontal: spacing.lg,
    },
    fullWidth: { width: '100%' },
    disabled: { opacity: 0.45 },
    primary: { backgroundColor: colors.buttonPrimaryBg },
    secondary: { backgroundColor: colors.buttonSecondaryBg },
    ghost: { backgroundColor: 'transparent' },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    coral: { backgroundColor: colors.coral },
    text: { ...typography.label, fontSize: 16 },
    primaryText: { color: colors.buttonPrimaryText, fontFamily: 'Satoshi-Bold' },
    secondaryText: { color: colors.buttonSecondaryText },
    ghostText: { color: colors.buttonTertiaryText },
    outlineText: { color: colors.text },
    coralText: { color: colors.white, fontFamily: 'Satoshi-Bold' },
  });
}
