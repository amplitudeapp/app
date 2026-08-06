import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SessionCard } from '../session/SessionCard';
import { useProgram } from '../../hooks/useContent';
import { useProgramRunLogs } from '../../hooks/useProgramRunLogs';
import { filterLogsInCurrentWeek } from '../../lib/programProgress';
import { getOrderedProgramSessionSections } from '../../lib/programSessions';
import type { Method, SessionLog, Video } from '../../types';
import { spacing, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';

interface ActiveProgramWeekSessionsProps {
  programId: string;
  methods: Method[];
  showHeading: boolean;
  /** Titre de section (ex. « Cette semaine ») — affiché seulement si du contenu existe. */
  sectionTitle?: string;
  sessionLogs: SessionLog[];
  onOpenSession: (video: Video, programId: string) => void;
}

export function ActiveProgramWeekSessions({
  programId,
  methods,
  showHeading,
  sectionTitle,
  sessionLogs,
  onOpenSession,
}: ActiveProgramWeekSessionsProps) {
  const styles = useThemedStyles(createStyles);
  const { program, videos } = useProgram(programId);
  const { runLogs } = useProgramRunLogs(programId, sessionLogs);
  const methodTitle = program
    ? methods.find((method) => method.id === program.methodId)?.title ?? program.title
    : undefined;

  // Only this week's sessions show as done: the program repeats every week, so
  // a session played last week must be offered again.
  const completedVideoIds = useMemo(() => {
    if (!program) return new Set<string>();
    return new Set(
      filterLogsInCurrentWeek(runLogs)
        .filter((log) => log.programId === program.id)
        .map((log) => log.videoId)
    );
  }, [program, runLogs]);

  const sessionSections = useMemo(() => {
    if (!program) return [];
    return getOrderedProgramSessionSections(program, videos);
  }, [program, videos]);

  if (!program || sessionSections.length === 0) return null;

  return (
    <View style={styles.block}>
      {sectionTitle ? (
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{sectionTitle}</Text>
        </View>
      ) : null}
      {showHeading && methodTitle ? (
        <Text style={styles.heading}>{methodTitle}</Text>
      ) : null}
      {sessionSections.map((section) =>
        section.videos.map((video, index) => (
          <SessionCard
            key={video.id}
            video={video}
            index={
              section.type === 'complementary' ? String.fromCharCode(65 + index) : undefined
            }
            completed={completedVideoIds.has(video.id)}
            onPress={() => onOpenSession(video, program.id)}
          />
        ))
      )}
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    block: {
      marginBottom: spacing.sm,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
      marginTop: spacing.sm,
    },
    sectionTitle: {
      ...typography.h2,
      color: colors.text,
    },
    heading: {
      ...typography.label,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
    },
  });
}
