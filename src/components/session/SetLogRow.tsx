import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../../context/LocaleContext';
import { formatPreviousSet, SetDraft } from '../../lib/workoutLog';
import {
  getWorkoutFieldAccessoryId,
  KeyboardDismissAccessory,
} from '../ui/KeyboardDismissToolbar';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type SetLogRowProps = {
  exerciseId: string;
  set: SetDraft;
  onChangeReps: (value: string) => void;
  onChangeWeight: (value: string) => void;
  onToggleComplete: () => void;
};

export function SetLogRow({
  exerciseId,
  set,
  onChangeReps,
  onChangeWeight,
  onToggleComplete,
}: SetLogRowProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const previousLabel = formatPreviousSet(set.previous);
  const weightAccessoryId = getWorkoutFieldAccessoryId(exerciseId, set.setNumber, 'weight');
  const repsAccessoryId = getWorkoutFieldAccessoryId(exerciseId, set.setNumber, 'reps');

  return (
    <>
      {Platform.OS === 'ios' ? (
        <>
          <KeyboardDismissAccessory nativeID={weightAccessoryId} />
          <KeyboardDismissAccessory nativeID={repsAccessoryId} />
        </>
      ) : null}

      <View style={styles.row}>
        <View style={styles.setCell}>
          <Text style={styles.setLabel}>{set.setNumber}</Text>
        </View>

        <TextInput
          style={styles.input}
          value={set.weightKg}
          onChangeText={onChangeWeight}
          keyboardType="decimal-pad"
          inputAccessoryViewID={Platform.OS === 'ios' ? weightAccessoryId : undefined}
          placeholder="—"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={`Série ${set.setNumber}, charge en kilogrammes`}
        />

        <TextInput
          style={styles.input}
          value={set.reps}
          onChangeText={onChangeReps}
          keyboardType="number-pad"
          inputAccessoryViewID={Platform.OS === 'ios' ? repsAccessoryId : undefined}
          placeholder={String(set.targetReps)}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={`Série ${set.setNumber}, répétitions`}
          onSubmitEditing={Platform.OS === 'android' ? Keyboard.dismiss : undefined}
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

      {/* Only while the values are still the previous session's — once the user
          ticks or edits the set, the reminder would just be noise. */}
      {set.prefilled && previousLabel ? (
        <Text style={styles.previousHint}>{t('workout.lastTime', { value: previousLabel })}</Text>
      ) : null}
    </>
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
    previousHint: {
      ...typography.caption,
      color: colors.textMuted,
      marginLeft: 36 + spacing.xs,
      marginTop: 2,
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
