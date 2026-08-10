import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Card } from '../ui/Card';
import { RingProgress } from '../ui/ProgressBar';
import { useProgram } from '../../hooks/useContent';
import { useProgramRunLogs } from '../../hooks/useProgramRunLogs';
import { computeProgramProgress } from '../../lib/programProgress';
import type { Method, SessionLog } from '../../types';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTranslation } from '../../context/LocaleContext';

interface ActiveProgramSummaryCardProps {
  programId: string;
  methods: Method[];
  sessionLogs: SessionLog[];
  onPress: () => void;
  showResume?: boolean;
}

export function ActiveProgramSummaryCard({
  programId,
  methods,
  sessionLogs,
  onPress,
  showResume = false,
}: ActiveProgramSummaryCardProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const { program, videos } = useProgram(programId);
  const { runLogs, ready: runLogsReady } = useProgramRunLogs(programId, sessionLogs);

  const stats = useMemo(() => {
    if (!runLogsReady) return null;
    if (!program || videos.length === 0) return null;
    return computeProgramProgress(program, videos, runLogs);
  }, [runLogsReady, program, videos, runLogs]);

  if (!program) return null;

  const methodTitle = methods.find((method) => method.id === program.methodId)?.title ?? program.title;
  const progressPercent = Math.round((stats?.programProgress ?? 0) * 100);

  return (
    <TouchableOpacity
      activeOpacity={showResume ? 1 : 0.9}
      onPress={showResume ? undefined : onPress}
      disabled={showResume}
    >
      <Card elevated style={styles.card}>
        <View style={styles.row}>
          <View style={styles.text}>
            <Text style={styles.methodLabel} numberOfLines={1}>
              {methodTitle}
            </Text>
            <Text style={styles.programTitle} numberOfLines={2}>
              {program.title}
            </Text>
            <Text style={styles.progressText}>
              {!program.tracksProgress
                ? t('home.librarySessions', { count: stats?.totalProgramSessions ?? 0 })
                : stats && stats.currentWeek > 0 && program.durationWeeks > 0
                  ? t('home.programWeek', {
                      week: stats.currentWeek,
                      total: program.durationWeeks,
                    })
                  : t('home.programProgressPercent', { percent: progressPercent })}
            </Text>
          </View>
          {/* Pas d'anneau sur une bibliothèque : il n'y a aucun total à atteindre. */}
          {program.tracksProgress ? (
            <RingProgress progress={stats?.programProgress ?? 0} size={72} />
          ) : null}
        </View>
        {showResume ? (
          <TouchableOpacity style={styles.resumeBtn} onPress={onPress} activeOpacity={0.85}>
            <Text style={styles.resumeText}>{t('home.resume')}</Text>
          </TouchableOpacity>
        ) : null}
      </Card>
    </TouchableOpacity>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    card: {
      padding: spacing.lg,
      marginBottom: spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    text: {
      flex: 1,
      minWidth: 0,
    },
    methodLabel: {
      ...typography.caption,
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    programTitle: {
      ...typography.h3,
      color: colors.text,
      marginTop: spacing.xs,
    },
    progressText: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },
    resumeBtn: {
      alignSelf: 'flex-start',
      marginTop: spacing.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
    },
    resumeText: {
      ...typography.label,
      fontSize: 13,
      color: colors.text,
    },
  });
}

/** @deprecated Use ActiveProgramSummaryCard */
export const ActiveProgramCard = ActiveProgramSummaryCard;
