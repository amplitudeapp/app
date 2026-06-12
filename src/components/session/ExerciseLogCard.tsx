import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExerciseDraft } from '../../lib/workoutLog';
import { SetLogRow } from './SetLogRow';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type ExerciseLogCardProps = {
  exercise: ExerciseDraft;
  isCurrent: boolean;
  onChangeReps: (setNumber: number, value: string) => void;
  onChangeWeight: (setNumber: number, value: string) => void;
  onToggleComplete: (setNumber: number) => void;
};

export function ExerciseLogCard({
  exercise,
  isCurrent,
  onChangeReps,
  onChangeWeight,
  onToggleComplete,
}: ExerciseLogCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();

  return (
    <View style={[styles.card, isCurrent && styles.cardCurrent]}>
      {isCurrent ? (
        <View style={styles.currentBadge}>
          <Ionicons name="flash" size={12} color={colors.accent} />
          <Text style={styles.currentLabel}>En cours</Text>
        </View>
      ) : null}

      <Text style={styles.name}>{exercise.name}</Text>
      {exercise.muscleGroups ? (
        <Text style={styles.muscles}>{exercise.muscleGroups}</Text>
      ) : null}

      <View style={styles.tableHeader}>
        <Text style={[styles.headerCell, styles.setHeader]}>SÉRIE</Text>
        <Text style={styles.headerCell}>KG</Text>
        <Text style={styles.headerCell}>REPS</Text>
        <View style={styles.checkHeader} />
      </View>

      <View style={styles.sets}>
        {exercise.sets.map((set) => (
          <SetLogRow
            key={set.setNumber}
            set={set}
            onChangeReps={(value) => onChangeReps(set.setNumber, value)}
            onChangeWeight={(value) => onChangeWeight(set.setNumber, value)}
            onToggleComplete={() => onToggleComplete(set.setNumber)}
          />
        ))}
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      padding: spacing.md,
      gap: spacing.sm,
      ...shadows.sm,
    },
    cardCurrent: {
      borderColor: colors.accent,
      ...shadows.accent,
    },
    currentBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    currentLabel: {
      ...typography.caption,
      color: colors.accent,
      fontFamily: 'Satoshi-Bold',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    name: {
      ...typography.label,
      color: colors.text,
      fontSize: 17,
    },
    muscles: {
      ...typography.bodySmall,
      color: colors.textSecondary,
    },
    tableHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    headerCell: {
      flex: 1,
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      fontFamily: 'Satoshi-Bold',
      letterSpacing: 0.5,
    },
    setHeader: {
      flex: 0,
      width: 36,
    },
    checkHeader: {
      width: 40,
    },
    sets: {
      gap: spacing.sm,
    },
  });
}
