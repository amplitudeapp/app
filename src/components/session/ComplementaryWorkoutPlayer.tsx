import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { VimeoPlayer } from '../video/VimeoPlayer';
import { WorkoutCongratsScreen } from './WorkoutCongratsScreen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Video as VideoType, VideoExercise, WorkoutSetLog } from '../../types';
import { ExerciseLogCard } from './ExerciseLogCard';
import {
  buildExerciseDrafts,
  countCompletedSets,
  countTotalSets,
  toggleSetCompleted,
  updateSetField,
  ExerciseDraft,
} from '../../lib/workoutLog';
import { spacing, radius, typography } from '../../theme';
import {
  AndroidKeyboardToolbar,
} from '../ui/KeyboardDismissToolbar';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

type WorkoutPhase = 'exercise' | 'congrats';

type ComplementaryWorkoutPlayerProps = {
  session: VideoType;
  exercises: VideoExercise[];
  /** Sets logged the last time this session was trained. */
  previousSets?: WorkoutSetLog[];
  saving: boolean;
  onClose: () => void;
  onComplete: (drafts: ExerciseDraft[], elapsedSeconds: number) => void;
};

export function ComplementaryWorkoutPlayer({
  session,
  exercises,
  previousSets,
  saving,
  onClose,
  onComplete,
}: ComplementaryWorkoutPlayerProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const videoHeight = Math.round(windowWidth * (9 / 16));

  // exercises and previousSets are resolved together by the screen, so the
  // initial drafts already carry last session's numbers.
  const [drafts, setDrafts] = useState(() => buildExerciseDrafts(exercises, previousSets));
  const [activeIndex, setActiveIndex] = useState(0);
  const [phase, setPhase] = useState<WorkoutPhase>('exercise');
  const [playerReady, setPlayerReady] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const totalSets = countTotalSets(drafts);
  const completedSets = countCompletedSets(drafts);
  const progressRatio = totalSets > 0 ? completedSets / totalSets : 0;
  const isFirstExercise = activeIndex === 0;
  const isLastExercise = activeIndex >= exercises.length - 1;

  const activeExercise = exercises[activeIndex];
  const activeDraft = drafts[activeIndex];
  const currentVideoId = activeExercise?.vimeoVideoId;
  const currentVideoHash = activeExercise?.vimeoHash;

  useEffect(() => {
    if (phase === 'congrats') return;
    const timer = setInterval(() => setElapsedSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    setPlayerReady(false);
  }, [currentVideoId, currentVideoHash, activeIndex]);

  useEffect(() => {
    if (phase === 'congrats') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [phase]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleToggleSet = (setNumber: number) => {
    if (!activeDraft) return;
    setDrafts((prev) => toggleSetCompleted(prev, activeDraft.exerciseId, setNumber));
  };

  const handleChangeReps = (setNumber: number, value: string) => {
    if (!activeDraft) return;
    setDrafts((prev) => updateSetField(prev, activeDraft.exerciseId, setNumber, 'reps', value));
  };

  const handleChangeWeight = (setNumber: number, value: string) => {
    if (!activeDraft) return;
    setDrafts((prev) => updateSetField(prev, activeDraft.exerciseId, setNumber, 'weightKg', value));
  };

  const goToPrevious = () => {
    if (isFirstExercise) return;
    setActiveIndex((index) => index - 1);
  };

  const goToNext = () => {
    if (isLastExercise) {
      setPhase('congrats');
      return;
    }
    setActiveIndex((index) => index + 1);
  };

  const handleFinish = () => {
    onComplete(drafts, elapsedSeconds);
  };

  if (phase === 'congrats') {
    return (
      <WorkoutCongratsScreen
        sessionTitle={session.title}
        exerciseCount={exercises.length}
        elapsedSeconds={elapsedSeconds}
        saving={saving}
        onFinish={handleFinish}
      />
    );
  }

  if (!activeDraft || !activeExercise) {
    return null;
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity onPress={onClose} style={styles.iconBtn} accessibilityLabel={t('common.close')}>
          <Ionicons name="close" size={22} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {session.title}
          </Text>
          <Text style={styles.headerMeta}>
            {formatTime(elapsedSeconds)} · {Math.round(progressRatio * 100)}%
          </Text>
        </View>

        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.progressRow}>
        {exercises.map((exercise, index) => (
          <View
            key={exercise.id}
            style={[
              styles.progressSegment,
              index <= activeIndex && styles.progressSegmentActive,
              index < activeIndex && styles.progressSegmentDone,
            ]}
          />
        ))}
      </View>

      {currentVideoId ? (
        <View style={styles.videoSection}>
          <View style={[styles.videoFrame, { width: windowWidth, height: videoHeight }]}>
            {!playerReady ? (
              <ActivityIndicator size="large" color={colors.accent} style={styles.videoLoader} />
            ) : null}
            <VimeoPlayer
              key={`${activeExercise.id}-${currentVideoId}-${currentVideoHash ?? ''}`}
              videoId={currentVideoId}
              hash={currentVideoHash}
              mode="signature"
              presentation="direct"
              style={StyleSheet.absoluteFill}
              onReady={() => setPlayerReady(true)}
            />
          </View>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 88 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ExerciseLogCard
          exercise={activeDraft}
          isCurrent
          variant="plain"
          showCurrentBadge={false}
          onChangeReps={handleChangeReps}
          onChangeWeight={handleChangeWeight}
          onToggleComplete={handleToggleSet}
        />
      </ScrollView>

      <AndroidKeyboardToolbar bottomOffset={72} />

      <View style={[styles.navBar, { paddingBottom: insets.bottom + spacing.md }]}>
        <TouchableOpacity
          onPress={goToPrevious}
          style={[styles.navBtn, isFirstExercise && styles.navBtnDisabled]}
          disabled={isFirstExercise}
          accessibilityLabel={t('workout.previousExercise')}
        >
          <Ionicons
            name="chevron-back"
            size={28}
            color={isFirstExercise ? colors.textMuted : colors.text}
          />
        </TouchableOpacity>

        <Text style={styles.navCounter}>
          {t('workout.exerciseProgress', {
            current: activeIndex + 1,
            total: exercises.length,
          })}
        </Text>

        <TouchableOpacity
          onPress={goToNext}
          style={styles.navBtn}
          accessibilityLabel={
            isLastExercise ? t('workout.finishSession') : t('workout.nextExercise')
          }
        >
          <Ionicons
            name={isLastExercise ? 'checkmark' : 'chevron-forward'}
            size={isLastExercise ? 24 : 28}
            color={colors.text}
          />
        </TouchableOpacity>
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
    headerSpacer: {
      width: 44,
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
    progressSegmentActive: {
      backgroundColor: colors.accent,
    },
    progressSegmentDone: {
      backgroundColor: colors.text,
    },
    videoSection: {
      backgroundColor: '#000',
      marginBottom: spacing.md,
    },
    videoFrame: {
      backgroundColor: '#000',
      overflow: 'hidden',
    },
    videoLoader: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.35)',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
    },
    navBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
    navBtn: {
      width: 52,
      height: 52,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    navBtnDisabled: {
      opacity: 0.45,
    },
    navCounter: {
      ...typography.label,
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
  });
}
