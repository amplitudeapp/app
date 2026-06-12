import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Alert,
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
import { useSubscription } from '../../src/context/SubscriptionContext';
import { formatDuration } from '../../src/lib/format';
import { canAccessVideo } from '../../src/lib/contentAccess';
import { toWorkoutSetInputs, ExerciseDraft } from '../../src/lib/workoutLog';
import { Video as VideoType, VideoExercise } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

const { width } = Dimensions.get('window');

export default function SessionScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isPremium } = useAuth();
  const { showPremiumModal, requirePremium } = useSubscription();
  const playerRef = useRef<VimeoPlayerHandle>(null);

  const [session, setSession] = useState<VideoType | undefined>();
  const [exercises, setExercises] = useState<VideoExercise[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);

  const isSignature = session?.type === 'signature';
  const isWorkoutMode = !isSignature && exercises.length > 0;
  const progress = duration > 0 ? position / duration : 0;
  const progressPercent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  useEffect(() => {
    if (!id) {
      setLoadingSession(false);
      return;
    }

    setLoadingSession(true);
    Promise.all([
      contentService.getVideoById(id),
      contentService.getExercisesByVideoId(id),
    ]).then(([video, videoExercises]) => {
      if (video && !canAccessVideo(video, isPremium)) {
        setLoadingSession(false);
        requirePremium('session');
        router.back();
        return;
      }
      setSession(video);
      setExercises(videoExercises);
      if (video) setDuration(video.durationSeconds);
      setLoadingSession(false);
    });
  }, [id, isPremium, requirePremium, router]);

  const persistSession = useCallback(
    async (workoutDrafts?: ExerciseDraft[]) => {
      if (!session || completed || !user) return;

      setSaving(true);
      try {
        const setInputs = workoutDrafts ? toWorkoutSetInputs(workoutDrafts) : [];
        const durationSeconds = Math.round(duration || session.durationSeconds);

        let savedLog;
        if (setInputs.length > 0) {
          savedLog = await api.sessions.logSessionWithWorkoutSets(
            {
              userId: user.id,
              videoId: session.id,
              programId: session.programId,
              completedAt: new Date().toISOString(),
              durationSeconds,
            },
            setInputs
          );
        } else {
          savedLog = await api.sessions.logSession({
            userId: user.id,
            videoId: session.id,
            programId: session.programId,
            completedAt: new Date().toISOString(),
            durationSeconds,
          });
        }

        await healthService.syncWorkout({
          type: 'flexibility',
          durationMinutes: Math.round(durationSeconds / 60),
          startDate: new Date(Date.now() - durationSeconds * 1000),
          endDate: new Date(),
        });

        setCompleted(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        router.replace({
          pathname: '/session-log/[id]',
          params: { id: savedLog.id },
        });

        if (!isPremium) {
          setTimeout(() => showPremiumModal('session'), 600);
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Impossible d\'enregistrer le training.';
        Alert.alert('Erreur', message);
      } finally {
        setSaving(false);
      }
    },
    [session, completed, user, duration, isPremium, showPremiumModal, router]
  );

  const handleComplete = useCallback(async () => {
    await persistSession();
  }, [persistSession]);

  const handleWorkoutComplete = useCallback(
    async (drafts: ExerciseDraft[]) => {
      await persistSession(drafts);
    },
    [persistSession]
  );

  const togglePlay = async () => {
    if (isPlaying) playerRef.current?.pause();
    else playerRef.current?.play();
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (loadingSession) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.accent} />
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

  if (isWorkoutMode) {
    return (
      <View style={styles.container}>
        <View style={styles.hiddenPlayer} pointerEvents="none">
          <VimeoPlayer
            ref={playerRef}
            videoId={session.vimeoVideoId}
            hash={session.vimeoHash}
            mode="complementary"
            style={styles.hiddenVideo}
            onReady={() => setPlayerReady(true)}
            onProgress={(seconds, total) => {
              setPosition(seconds);
              if (total > 0) setDuration(total);
            }}
            onPlayingChange={setIsPlaying}
          />
        </View>

        <ComplementaryWorkoutPlayer
          session={session}
          exercises={exercises}
          elapsedSeconds={position}
          isPlaying={isPlaying}
          completed={completed}
          saving={saving}
          onTogglePlay={togglePlay}
          onClose={() => router.back()}
          onComplete={handleWorkoutComplete}
        />

        {!playerReady ? (
          <ActivityIndicator
            size="small"
            color={colors.accent}
            style={styles.hiddenLoader}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.sessionType}>
            {isSignature ? 'Cours signature' : 'Training'}
          </Text>
          <Text style={styles.sessionTitle} numberOfLines={1}>{session.title}</Text>
        </View>
      </View>

      <View style={styles.playerContainer}>
        {!playerReady && (
          <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
        )}
        <VimeoPlayer
          ref={playerRef}
          videoId={session.vimeoVideoId}
          hash={session.vimeoHash}
          mode={isSignature ? 'signature' : 'complementary'}
          style={styles.video}
          onReady={() => setPlayerReady(true)}
          onProgress={(seconds, total) => {
            setPosition(seconds);
            if (total > 0) setDuration(total);
          }}
          onPlayingChange={setIsPlaying}
          onComplete={handleComplete}
        />

        {!isSignature && (
          <View style={styles.silentOverlay} pointerEvents="box-none">
            <Text style={styles.timer}>{formatTime(position)}</Text>
            <Text style={styles.timerTotal}>/ {formatDuration(session.durationSeconds)}</Text>
            <Text style={styles.silentHint}>Séries · Répétitions · Respiration</Text>
            <TouchableOpacity style={styles.playButton} onPress={togglePlay}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color={colors.textInverse} />
            </TouchableOpacity>
          </View>
        )}
      </View>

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
          <TouchableOpacity style={styles.completeButton} onPress={handleComplete}>
            <Text style={styles.completeButtonText}>Terminer la séance</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { alignItems: 'center', justifyContent: 'center' },
  hiddenPlayer: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    overflow: 'hidden',
  },
  hiddenVideo: { width: 1, height: 1 },
  hiddenLoader: { position: 'absolute', top: -100 },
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
  sessionType: { ...typography.caption, color: colors.accent, fontSize: 10 },
  sessionTitle: { ...typography.label, color: colors.text },
  playerContainer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  video: { width, flex: 1 },
  loader: { position: 'absolute', alignSelf: 'center', zIndex: 1 },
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
  playButton: {
    marginTop: spacing.xl,
    width: 80,
    height: 80,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.accent,
  },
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
  completeButtonText: { ...typography.label, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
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
