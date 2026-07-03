import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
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
  showCurrentBadge?: boolean;
  /** plain = contenu directement dans les marges écran (séance en cours) */
  variant?: 'card' | 'plain';
  onChangeReps: (setNumber: number, value: string) => void;
  onChangeWeight: (setNumber: number, value: string) => void;
  onToggleComplete: (setNumber: number) => void;
};

export function ExerciseLogCard({
  exercise,
  isCurrent,
  showCurrentBadge = true,
  variant = 'card',
  onChangeReps,
  onChangeWeight,
  onToggleComplete,
}: ExerciseLogCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const isPlain = variant === 'plain';
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  return (
    <View style={isPlain ? styles.plain : [styles.card, isCurrent && styles.cardCurrent]}>
      {isCurrent && showCurrentBadge ? (
        <View style={styles.currentBadge}>
          <Ionicons name="flash" size={12} color={colors.accentText} />
          <Text style={styles.currentLabel}>En cours</Text>
        </View>
      ) : null}

      <Text style={styles.name}>{exercise.name}</Text>
      {exercise.muscleGroups ? (
        <Text style={styles.muscles}>{exercise.muscleGroups}</Text>
      ) : null}
      {exercise.description ? (
        <View>
          <TouchableOpacity
            style={styles.descriptionToggle}
            onPress={() => setDescriptionExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ expanded: descriptionExpanded }}
          >
            <Text style={styles.descriptionToggleText}>
              {descriptionExpanded ? 'Masquer les consignes' : 'Voir les consignes'}
            </Text>
            <Ionicons
              name={descriptionExpanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.descriptionToggleColor}
            />
          </TouchableOpacity>
          {descriptionExpanded ? (
            <Text style={styles.description}>{exercise.description}</Text>
          ) : null}
        </View>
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
            exerciseId={exercise.exerciseId}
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
    plain: {
      gap: spacing.md,
    },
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
      borderColor: colors.accentText,
      ...shadows.accent,
    },
    currentBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    currentLabel: {
      ...typography.caption,
      color: colors.accentText,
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
    description: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      lineHeight: 20,
      marginTop: spacing.sm,
    },
    descriptionToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
    },
    descriptionToggleText: {
      ...typography.label,
      color: colors.descriptionToggleColor,
      fontFamily: 'Satoshi-Bold',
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
