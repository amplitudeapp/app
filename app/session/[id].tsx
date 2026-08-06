import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { VimeoPlayer, VimeoPlayerHandle } from '../../src/components/video/VimeoPlayer';
import { ComplementaryWorkoutPlayer } from '../../src/components/session/ComplementaryWorkoutPlayer';
import { contentService } from '../../src/services/supabase/content';
import { api } from '../../src/services/api/client';
import { healthService } from '../../src/services/health';
import { useAuth } from '../../src/context/AuthContext';
import { formatDuration } from '../../src/lib/format';
import { isVideoOnlySessionType } from '../../src/lib/sessionTypes';
import { toWorkoutSetInputs, ExerciseDraft } from '../../src/lib/workoutLog';
import { Video as VideoType, VideoExercise, WorkoutSetLog } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { exitSession } from '../../src/navigation/sessionNavigation';
import { cancelPlannedSessionReminder } from '../../src/lib/scheduledSessionReminders';
import { refreshHomeSessionCache, markSessionsMutated } from '../../src/lib/homeSessionCache';
import { ProgramCompleteSheet } from '../../src/components/home/ProgramCompleteSheet';
import {
  isProgramComplete,
  registerProgramActivity,
  resolveProgramIdForVideo,
  restartProgramActivity,
  syncActiveProgramsFromLogs,
} from '../../src/lib/activePrograms';
import {
  filterLogsForProgramRun,
  getProgramRestartAt,
  markProgramCompleteCongratsShown,
  wasProgramCompleteCongratsShown,
} from '../../src/lib/programRestart';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

export default function SessionScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { id, scheduledId, returnTo } = useLocalSearchParams<{
    id: string;
    scheduledId?: string;
    returnTo?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const playerRef = useRef<VimeoPlayerHandle>(null);

  const [session, setSession] = useState<VideoType | undefined>();
  const [exercises, setExercises] = useState<VideoExercise[]>([]);
  const [previousSets, setPreviousSets] = useState<WorkoutSetLog[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [videoFinished, setVideoFinished] = useState(false);
  const [programCompleteVisible, setProgramCompleteVisible] = useState(false);
  const [completedProgram, setCompletedProgram] = useState<{ id: string; title: string } | null>(
    null
  );
  const pendingNavigationRef = useRef<{
    isWorkout: boolean;
    savedLogId: string;
  } | null>(null);

  const isSignature = session?.type === 'signature';
  const isMobility = session?.type === 'mobility';
  const isVideoOnly = session ? isVideoOnlySessionType(session.type) : false;
  const isWorkoutMode = exercises.length > 0 && session?.type === 'complementary';
  const isSilentTraining = session?.type === 'complementary' && !isWorkoutMode;
  const progress = duration > 0 ? position / duration : 0;
  const progressPercent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const canCompleteVideoSession =
    !isVideoOnly || videoFinished || (duration > 0 && position >= duration * 0.98);

  useEffect(() => {
    if (!id) {
      setLoadingSession(false);
      return;
    }

    setLoadingSession(true);
    setVideoFinished(false);
    setPosition(0);
    Promise.all([
      contentService.getVideoById(id),
      contentService.getExercisesByVideoId(id),
      // What was logged the last time this session was trained, so the workout
      // starts from there instead of a blank sheet.
      api.sessions.getLastWorkoutSetsForVideo(id).catch(() => [] as WorkoutSetLog[]),
    ]).then(([video, videoExercises, lastSets]) => {
      setSession(video);
      setExercises(videoExercises);
      setPreviousSets(lastSets);
      if (video) setDuration(video.durationSeconds);
      setLoadingSession(false);
    });
  }, [id, router]);

  useEffect(() => {
    if (!session || !user) return;

    let cancelled = false;
    void (async () => {
      const programId =
        session.programId ||
        user.currentProgramId ||
        (await resolveProgramIdForVideo(session.id));
      if (cancelled || !programId) return;
      await registerProgramActivity(user, programId, updateUser);
    })();

    return () => {
      cancelled = true;
    };
  }, [session?.id, session?.programId, user, updateUser]);

  useEffect(() => {
    if (!isSilentTraining || completed) return;
    const timer = setInterval(() => setElapsedSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [isSilentTraining, completed]);

  const persistSession = useCallback(
    async (workoutDrafts?: ExerciseDraft[], elapsedOverride?: number) => {
      if (!session || completed || !user) return;

      setSaving(true);
      try {
        const setInputs = workoutDrafts ? toWorkoutSetInputs(workoutDrafts) : [];
        const durationSeconds = Math.round(
          elapsedOverride ??
            ((isSilentTraining ? elapsedSeconds : duration) || session.durationSeconds)
        );

        let savedLog;
        const programId =
          session.programId ||
          user.currentProgramId ||
          (await resolveProgramIdForVideo(session.id)) ||
          '';
        if (setInputs.length > 0) {
          savedLog = await api.sessions.logSessionWithWorkoutSets(
            {
              userId: user.id,
              videoId: session.id,
              programId,
              completedAt: new Date().toISOString(),
              durationSeconds,
            },
            setInputs
          );
        } else {
          savedLog = await api.sessions.logSession({
            userId: user.id,
            videoId: session.id,
            programId,
            completedAt: new Date().toISOString(),
            durationSeconds,
          });
        }

        if (scheduledId) {
          await api.sessions.completeScheduled(user.id, scheduledId);
          await cancelPlannedSessionReminder(scheduledId);
        }

        await healthService.syncWorkout({
          type: 'flexibility',
          durationMinutes: Math.round(durationSeconds / 60),
          startDate: new Date(Date.now() - durationSeconds * 1000),
          endDate: new Date(),
        });

        const logs = await api.sessions.getLogs(user.id);
        await syncActiveProgramsFromLogs(user, logs, updateUser);

        // Push the fresh session data into the shared Home cache and flag a
        // mutation, so the progress ring, weekly stats and history reflect this
        // completion immediately instead of waiting out the focus-refetch
        // throttles (root cause of the "reste à 0 %" / missing history bug).
        await refreshHomeSessionCache(user.id);
        markSessionsMutated();

        setCompleted(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        let showProgramComplete = false;
        if (programId) {
          const program = await contentService.getProgramById(programId);
          const programVideos = program
            ? await contentService.getVideosByProgram(programId)
            : [];
          const restartAt = await getProgramRestartAt(programId);
          const runLogs = filterLogsForProgramRun(restartAt, logs);
          if (
            program &&
            isProgramComplete(program, programVideos, runLogs) &&
            !(await wasProgramCompleteCongratsShown(programId))
          ) {
            await markProgramCompleteCongratsShown(programId);
            setCompletedProgram({ id: programId, title: program.title });
            setProgramCompleteVisible(true);
            pendingNavigationRef.current = {
              isWorkout: setInputs.length > 0,
              savedLogId: savedLog.id,
            };
            showProgramComplete = true;
          }
        }

        if (!showProgramComplete) {
          if (setInputs.length > 0) {
            exitSession(returnTo);
          } else {
            router.replace({
              pathname: '/session-log/[id]',
              params: { id: savedLog.id },
            });
          }
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Impossible d\'enregistrer le training.';
        Alert.alert('Erreur', message);
      } finally {
        setSaving(false);
      }
    },
    [session, completed, user, duration, elapsedSeconds, isSilentTraining, router, scheduledId, updateUser, returnTo]
  );

  const handleComplete = useCallback(async () => {
    await persistSession();
  }, [persistSession]);

  const handleWorkoutComplete = useCallback(
    async (drafts: ExerciseDraft[], workoutElapsedSeconds: number) => {
      await persistSession(drafts, workoutElapsedSeconds);
    },
    [persistSession]
  );

  const finishAfterProgramComplete = useCallback(() => {
    setProgramCompleteVisible(false);
    const pending = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    if (!pending) return;

    if (pending.isWorkout) {
      exitSession(returnTo);
      return;
    }

    router.replace({
      pathname: '/session-log/[id]',
      params: { id: pending.savedLogId },
    });
  }, [router, returnTo]);

  const handleRedoProgram = useCallback(async () => {
    if (!completedProgram || !user) return;
    await restartProgramActivity(user, completedProgram.id, updateUser);
    setProgramCompleteVisible(false);
    pendingNavigationRef.current = null;
    router.replace(`/program/${completedProgram.id}`);
  }, [completedProgram, router, updateUser, user]);

  const programCompleteModal = (
    <ProgramCompleteSheet
      visible={programCompleteVisible}
      firstName={user?.firstName}
      programTitle={completedProgram?.title}
      onClose={finishAfterProgramComplete}
      onRedo={handleRedoProgram}
    />
  );

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (loadingSession) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.accentText} />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Séance introuvable.</Text>
      </View>
    );
  }

  const descriptionText = session.description?.trim();

  if (isWorkoutMode) {
    return (
      <>
        <View style={styles.container}>
          <ComplementaryWorkoutPlayer
            session={session}
            exercises={exercises}
            previousSets={previousSets}
            saving={saving}
            onClose={() => exitSession(returnTo)}
            onComplete={handleWorkoutComplete}
          />
        </View>
        {programCompleteModal}
      </>
    );
  }

  return (
    <>
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => exitSession(returnTo)} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.sessionType}>
            {isSignature
              ? 'Cours signature'
              : isMobility
                ? 'Mobilité / Échauffement'
                : 'Training'}
          </Text>
          <Text style={styles.sessionTitle} numberOfLines={1}>{session.title}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.playerContainer}>
          {isVideoOnly ? (
            <>
              {!playerReady && (
                <ActivityIndicator size="large" color={colors.accentText} style={styles.loader} />
              )}
              <VimeoPlayer
                ref={playerRef}
                videoId={session.vimeoVideoId}
                hash={session.vimeoHash}
                mode="signature"
                style={styles.video}
                onReady={() => setPlayerReady(true)}
                onProgress={(seconds, total) => {
                  setPosition(seconds);
                  if (total > 0) setDuration(total);
                }}
                onComplete={() => setVideoFinished(true)}
              />
            </>
          ) : (
            <View style={styles.silentOverlay}>
              <Text style={styles.timer}>{formatTime(elapsedSeconds)}</Text>
              <Text style={styles.timerTotal}>/ {formatDuration(session.durationSeconds)}</Text>
              <Text style={styles.silentHint}>Séries · Répétitions · Respiration</Text>
            </View>
          )}
        </View>

        {descriptionText ? (
          <View style={styles.descriptionSection}>
            <Text style={styles.description}>{descriptionText}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
        </View>

        {completed ? (
          <View style={styles.completedBanner}>
            <Ionicons name="checkmark-circle" size={24} color={colors.success} />
            <Text style={styles.completedText}>Séance enregistrée</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.completeButton, !canCompleteVideoSession && styles.completeButtonDisabled]}
            onPress={handleComplete}
            disabled={!canCompleteVideoSession || saving}
          >
            <Text
              style={[
                styles.completeButtonText,
                !canCompleteVideoSession && styles.completeButtonTextDisabled,
              ]}
            >
              Terminer la séance
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
    {programCompleteModal}
    </>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: { flex: 1 },
  sessionType: { ...typography.caption, color: colors.accentText, fontSize: 10 },
  sessionTitle: { ...typography.label, color: colors.text },
  content: { flex: 1 },
  contentContainer: { flexGrow: 1 },
  playerContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
    justifyContent: 'center',
  },
  video: { width: '100%', height: '100%' },
  loader: { position: 'absolute', alignSelf: 'center', zIndex: 1 },
  descriptionSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 24,
  },
  silentOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(11,11,11,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timer: {
    fontSize: 72,
    fontFamily: 'Satoshi-Light',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  timerTotal: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  silentHint: { ...typography.bodySmall, color: colors.textSecondary, marginTop: spacing.lg },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  progressTrack: {
    height: 6,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.full,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  progressFill: { height: 6, backgroundColor: colors.accent, borderRadius: radius.full },
  completeButton: {
    backgroundColor: colors.accent,
    padding: spacing.md + 2,
    borderRadius: radius.full,
    alignItems: 'center',
    ...shadows.accent,
  },
  completeButtonDisabled: {
    backgroundColor: colors.surfaceMuted,
    ...shadows.sm,
  },
  completeButtonText: { ...typography.label, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
  completeButtonTextDisabled: { color: colors.textMuted },
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.successMuted,
    borderRadius: radius.lg,
  },
  completedText: { color: colors.success, fontFamily: 'Satoshi-Bold' },
  errorText: { color: colors.textSecondary, textAlign: 'center', marginTop: 100 },
  });
}
