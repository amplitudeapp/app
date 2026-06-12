import React from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SetDraft } from '../../lib/workoutLog';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type SetLogRowProps = {
  set: SetDraft;
  onChangeReps: (value: string) => void;
  onChangeWeight: (value: string) => void;
  onToggleComplete: () => void;
};

export function SetLogRow({ set, onChangeReps, onChangeWeight, onToggleComplete }: SetLogRowProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.setCell}>
        <Text style={styles.setLabel}>{set.setNumber}</Text>
      </View>

      <TextInput
        style={styles.input}
        value={set.weightKg}
        onChangeText={onChangeWeight}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={`Série ${set.setNumber}, charge en kilogrammes`}
      />

      <TextInput
        style={styles.input}
        value={set.reps}
        onChangeText={onChangeReps}
        keyboardType="number-pad"
        placeholder={String(set.targetReps)}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={`Série ${set.setNumber}, répétitions`}
      />

      <TouchableOpacity
        style={[styles.checkBtn, set.completed && styles.checkBtnDone]}
        onPress={onToggleComplete}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: set.completed }}
        accessibilityLabel={`Série ${set.setNumber} terminée`}
      >
        <Ionicons
          name="checkmark"
          size={18}
          color={set.completed ? colors.textInverse : colors.textMuted}
        />
      </TouchableOpacity>
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    setCell: {
      width: 36,
      alignItems: 'center',
    },
    setLabel: {
      ...typography.label,
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    input: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      paddingHorizontal: spacing.sm,
      textAlign: 'center',
      color: colors.text,
      fontFamily: 'Satoshi-Medium',
      fontSize: 16,
      fontVariant: ['tabular-nums'],
    },
    checkBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    checkBtnDone: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
  });
}
