import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { api } from '../../src/services/api/client';
import { contentService } from '../../src/services/supabase/content';
import { formatDuration } from '../../src/lib/format';
import { groupWorkoutSets, ExerciseSetGroup } from '../../src/lib/workoutHistory';
import { SessionLog, Video, VideoExercise } from '../../src/types';
import { spacing, radius, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

export default function SessionLogDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { id: rawId } = useLocalSearchParams<{ id: string | string[] }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [log, setLog] = useState<SessionLog | null>(null);
  const [video, setVideo] = useState<Video | undefined>();
  const [groups, setGroups] = useState<ExerciseSetGroup[]>([]);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    api.sessions.getLogById(id).then(async (sessionLog) => {
      if (!sessionLog) {
        setLoading(false);
        return;
      }

      const [videoData, exercises] = await Promise.all([
        contentService.getVideoById(sessionLog.videoId),
        contentService.getExercisesByVideoId(sessionLog.videoId),
      ]);

      setLog(sessionLog);
      setVideo(videoData);
      setGroups(groupWorkoutSets(sessionLog.workoutSets ?? [], exercises));
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.accentText} />
      </View>
    );
  }

  if (!log) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Séance introuvable.</Text>
      </View>
    );
  }

  const isWorkout = (log.workoutSets?.length ?? 0) > 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + spacing.xxl,
        paddingHorizontal: spacing.lg,
      }}
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={22} color={colors.text} />
      </TouchableOpacity>

      <Text style={styles.badge}>Séance terminée</Text>
      <Text style={styles.typeBadge}>
        {video?.type === 'signature' ? 'Cours signature' : 'Training'}
      </Text>
      <Text style={styles.title}>{video?.title ?? 'Séance'}</Text>
      <Text style={styles.meta}>
        {format(new Date(log.completedAt), "EEEE d MMMM yyyy · HH:mm", { locale: fr })}
        {' · '}
        {formatDuration(log.durationSeconds)}
      </Text>

      {isWorkout ? (
        <View style={styles.groups}>
          {groups.map((group) => (
            <View key={group.exerciseId} style={styles.card}>
              <Text style={styles.exerciseName}>{group.name}</Text>
              {group.muscleGroups ? (
                <Text style={styles.muscles}>{group.muscleGroups}</Text>
              ) : null}

              <View style={styles.tableHeader}>
                <Text style={[styles.headerCell, styles.setHeader]}>SÉRIE</Text>
                <Text style={styles.headerCell}>KG</Text>
                <Text style={styles.headerCell}>REPS</Text>
                <View style={styles.checkHeader} />
              </View>

              {group.sets.map((set) => (
                <View key={set.id} style={styles.setRow}>
                  <Text style={[styles.cell, styles.setCell]}>{set.setNumber}</Text>
                  <Text style={styles.cell}>
                    {set.weightKg != null ? `${set.weightKg}` : '—'}
                  </Text>
                  <Text style={styles.cell}>
                    {set.reps ?? set.targetReps ?? '—'}
                  </Text>
                  <View style={styles.checkCell}>
                    {set.completed ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.accentText} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={colors.textMuted} />
                    )}
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Ionicons name="videocam-outline" size={32} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Séance guidée</Text>
          <Text style={styles.emptySub}>
            Ce cours n'a pas de données de charge. Seule la durée et la date sont enregistrées.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    centered: { alignItems: 'center', justifyContent: 'center' },
    backBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
      ...shadows.sm,
    },
    badge: {
      ...typography.caption,
      color: colors.success,
      fontFamily: 'Satoshi-Bold',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: spacing.xs,
    },
    typeBadge: {
      ...typography.caption,
      color: colors.accentText,
      fontFamily: 'Satoshi-Bold',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: spacing.xs,
    },
    title: {
      ...typography.display,
      color: colors.text,
      fontSize: 28,
      lineHeight: 34,
    },
    meta: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      marginTop: spacing.sm,
      marginBottom: spacing.xl,
    },
    groups: { gap: spacing.md },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      padding: spacing.md,
      gap: spacing.sm,
      ...shadows.sm,
    },
    exerciseName: {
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
      width: 28,
    },
    setRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    cell: {
      flex: 1,
      ...typography.label,
      color: colors.text,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    setCell: {
      flex: 0,
      width: 36,
      color: colors.textSecondary,
    },
    checkCell: {
      width: 28,
      alignItems: 'center',
    },
    emptyCard: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
      gap: spacing.sm,
      ...shadows.sm,
    },
    emptyTitle: {
      ...typography.h3,
      color: colors.text,
    },
    emptySub: {
      ...typography.bodySmall,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
    },
    errorText: {
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
}
