import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { AppColors } from '../theme/colors';
import { AppShadows } from '../theme/shadows';

export function useThemedStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (colors: AppColors, shadows: AppShadows) => T
): T {
  const { colors, shadows } = useTheme();
  return useMemo(() => StyleSheet.create(factory(colors, shadows)), [colors, shadows, factory]);
}
