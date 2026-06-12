import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Video as VideoType, VideoExercise } from '../../types';
import { ExerciseLogCard } from './ExerciseLogCard';
import {
  buildExerciseDrafts,
  countCompletedSets,
  countTotalSets,
  findCurrentExerciseIndex,
  toggleSetCompleted,
  updateSetField,
  toWorkoutSetInputs,
  ExerciseDraft,
} from '../../lib/workoutLog';
import { formatDuration } from '../../lib/format';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type ComplementaryWorkoutPlayerProps = {
  session: VideoType;
  exercises: VideoExercise[];
  elapsedSeconds: number;
  isPlaying: boolean;
  completed: boolean;
  saving: boolean;
  onTogglePlay: () => void;
  onClose: () => void;
  onComplete: (drafts: ExerciseDraft[]) => void;
};

export function ComplementaryWorkoutPlayer({
  session,
  exercises,
  elapsedSeconds,
  isPlaying,
  completed,
  saving,
  onTogglePlay,
  onClose,
  onComplete,
}: ComplementaryWorkoutPlayerProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [drafts, setDrafts] = useState(() => buildExerciseDrafts(exercises));

  const totalSets = countTotalSets(drafts);
  const completedSets = countCompletedSets(drafts);
  const progressRatio = totalSets > 0 ? completedSets / totalSets : 0;
  const currentExerciseIndex = findCurrentExerciseIndex(drafts);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const progressSegments = useMemo(() => {
    const segmentCount = exercises.length;
    const filled = Math.round(progressRatio * segmentCount);
    return Array.from({ length: segmentCount }, (_, index) => index < filled);
  }, [exercises.length, progressRatio]);

  const handleToggleSet = (exerciseId: string, setNumber: number) => {
    setDrafts((prev) => toggleSetCompleted(prev, exerciseId, setNumber));
  };

  const handleChangeReps = (exerciseId: string, setNumber: number, value: string) => {
    setDrafts((prev) => updateSetField(prev, exerciseId, setNumber, 'reps', value));
  };

  const handleChangeWeight = (exerciseId: string, setNumber: number, value: string) => {
    setDrafts((prev) => updateSetField(prev, exerciseId, setNumber, 'weightKg', value));
  };

  const handleFinish = () => {
    onComplete(drafts);
  };

  const hasLoggedSets = toWorkoutSetInputs(drafts).length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity onPress={onClose} style={styles.iconBtn} accessibilityLabel="Fermer">
          <Ionicons name="close" size={22} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>{session.title}</Text>
          <Text style={styles.headerMeta}>
            {formatTime(elapsedSeconds)} · {Math.round(progressRatio * 100)}%
          </Text>
        </View>

        <TouchableOpacity
          onPress={handleFinish}
          style={[styles.finishBtn, completed && styles.finishBtnDone]}
          disabled={saving || completed}
          accessibilityLabel="Terminer le training"
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.textInverse} />
          ) : (
            <Ionicons name="flag" size={20} color={completed ? colors.success : colors.textInverse} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.progressRow}>
        {progressSegments.map((filled, index) => (
          <View
            key={index}
            style={[styles.progressSegment, filled && styles.progressSegmentFilled]}
          />
        ))}
      </View>

      <TouchableOpacity style={styles.audioBar} onPress={onTogglePlay} activeOpacity={0.85}>
        <Ionicons name={isPlaying ? 'pause' : 'play'} size={18} color={colors.text} />
        <Text style={styles.audioLabel}>
          {isPlaying ? 'Musique en cours' : 'Lancer la musique'}
        </Text>
        <Text style={styles.audioDuration}>{formatDuration(session.durationSeconds)}</Text>
      </TouchableOpacity>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing.xxl + 72 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {drafts.map((exercise, index) => (
          <ExerciseLogCard
            key={exercise.exerciseId}
            exercise={exercise}
            isCurrent={index === currentExerciseIndex && !completed}
            onChangeReps={(setNumber, value) => handleChangeReps(exercise.exerciseId, setNumber, value)}
            onChangeWeight={(setNumber, value) => handleChangeWeight(exercise.exerciseId, setNumber, value)}
            onToggleComplete={(setNumber) => handleToggleSet(exercise.exerciseId, setNumber)}
          />
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        {completed ? (
          <View style={styles.completedBanner}>
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            <Text style={styles.completedText}>Training enregistré</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.completeButton, !hasLoggedSets && styles.completeButtonMuted]}
            onPress={handleFinish}
            disabled={saving}
          >
            <Text style={styles.completeButtonText}>
              {saving ? 'Enregistrement…' : 'Terminer le training'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
    },
    iconBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    headerCenter: {
      flex: 1,
    },
    headerTitle: {
      ...typography.label,
      color: colors.text,
    },
    headerMeta: {
      ...typography.caption,
      color: colors.textSecondary,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    finishBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.text,
      alignItems: 'center',
      justifyContent: 'center',
    },
    finishBtnDone: {
      backgroundColor: colors.successMuted,
    },
    progressRow: {
      flexDirection: 'row',
      gap: 4,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    progressSegment: {
      flex: 1,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
    },
    progressSegmentFilled: {
      backgroundColor: colors.text,
    },
    audioBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginHorizontal: spacing.lg,
      marginBottom: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    audioLabel: {
      ...typography.bodySmall,
      color: colors.text,
      flex: 1,
    },
    audioDuration: {
      ...typography.caption,
      color: colors.textMuted,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
    completeButton: {
      backgroundColor: colors.accent,
      padding: spacing.md + 2,
      borderRadius: radius.full,
      alignItems: 'center',
      ...shadows.accent,
    },
    completeButtonMuted: {
      opacity: 0.85,
    },
    completeButtonText: {
      ...typography.label,
      color: colors.textInverse,
      fontFamily: 'Satoshi-Bold',
    },
    completedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      backgroundColor: colors.successMuted,
      borderRadius: radius.lg,
    },
    completedText: {
      color: colors.success,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
