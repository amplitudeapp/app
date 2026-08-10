import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { RemoteImage } from '../../src/components/ui/RemoteImage';
import { SessionCard } from '../../src/components/session/SessionCard';
import { Badge } from '../../src/components/ui/Card';
import { Button } from '../../src/components/ui/Button';
import { formatDuration } from '../../src/lib/format';
import { getProgramSubtitleLabel } from '../../src/lib/programDisplay';
import { computeCourseProgress, filterLogsInCurrentWeek } from '../../src/lib/programProgress';
import { useAuth } from '../../src/context/AuthContext';
import { useProgram } from '../../src/hooks/useContent';
import {
  getOrderedProgramSessionSections,
  getProgramSessionVideos,
} from '../../src/lib/programSessions';
import { isProgramComplete, restartProgramActivity } from '../../src/lib/activePrograms';
import { filterLogsForProgram } from '../../src/lib/programRestart';
import { spacing, radius, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { openSession as navigateToSession } from '../../src/navigation/sessionNavigation';
import { api } from '../../src/services/api/client';
import { SessionLog } from '../../src/types';

const HERO_HEIGHT = 360;
const SHEET_OVERLAP = 32;

export default function ProgramDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const { program, videos, loading } = useProgram(id ?? '');
  const [runLogs, setRunLogs] = useState<SessionLog[]>([]);
  const [restarting, setRestarting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!user?.id || !id) {
        setRunLogs([]);
        return;
      }
      api.sessions
        .getLogs(user.id)
        .then((logs) => filterLogsForProgram(id, logs))
        .then(setRunLogs)
        .catch(() => setRunLogs([]));
    }, [user?.id, id])
  );

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.accentText} />
      </View>
    );
  }

  if (!program) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorText}>Programme introuvable.</Text>
      </View>
    );
  }

  const sessionSections = getOrderedProgramSessionSections(program, videos);
  const subtitleLabel = getProgramSubtitleLabel(program.subtitle);
  const programSessionVideos = getProgramSessionVideos(program, videos);
  const programComplete = isProgramComplete(program, videos, runLogs);
  // Ticked sessions reset every week: the program is meant to be repeated.
  const completedVideoIds = new Set(
    filterLogsInCurrentWeek(runLogs)
      .filter((log) => log.programId === program.id || programSessionVideos.some((v) => v.id === log.videoId))
      .map((log) => log.videoId)
  );

  const startSession = (videoId: string) => {
    const video = videos.find((v) => v.id === videoId);
    if (!video) return;
    navigateToSession(videoId, { returnTo: `/program/${program.id}` });
  };

  const handleRestartProgram = async () => {
    if (!user || restarting) return;
    setRestarting(true);
    try {
      await restartProgramActivity(user, program.id, updateUser);
      setRunLogs([]);
    } finally {
      setRestarting(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroWrap}>
          <RemoteImage uri={program.coverImageUrl} style={styles.hero} />
          <TouchableOpacity
            style={[styles.back, { top: insets.top + spacing.sm }]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t('programs.backLabel')}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} style={styles.backIcon} />
            <Text style={styles.backLabel}>{t('programs.backLabel')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.badgeRow}>
              {subtitleLabel ? (
                <Badge label={subtitleLabel} variant="default" />
              ) : null}
            </View>
            <Text style={styles.title}>{program.title}</Text>
          </View>

          {program.description?.trim() ? (
            <Text style={styles.description}>{program.description}</Text>
          ) : null}

          {sessionSections.length > 0 ? (
          <View style={styles.structure}>
            {sessionSections.map((section) => (
              <View key={section.type} style={styles.structureItem}>
                <View style={styles.structureIcon}>
                  <Ionicons
                    name={
                      section.type === 'signature'
                        ? 'videocam'
                        : section.type === 'mobility'
                          ? 'body-outline'
                          : 'timer-outline'
                    }
                    size={18}
                    color={colors.textInverse}
                  />
                </View>
                <View>
                  <Text style={styles.structureLabel}>
                    {section.type === 'signature'
                      ? section.videos.length > 1
                        ? t('programs.structureGuidedMany', { count: section.videos.length })
                        : t('programs.structureGuidedOne')
                      : section.type === 'mobility'
                        ? section.videos.length > 1
                          ? t('programs.structureMobilityMany', { count: section.videos.length })
                          : t('programs.structureMobilityOne')
                        : section.videos.length > 1
                          ? t('programs.structureComplementaryMany', { count: section.videos.length })
                          : t('programs.structureComplementaryOne')}
                  </Text>
                  <Text style={styles.structureMeta}>
                    {section.type === 'complementary'
                      ? t('programs.structureComplementaryMeta')
                      : section.type === 'signature'
                        ? t('programs.structureGuidedMeta', {
                            duration:
                              formatDuration(section.videos[0].durationSeconds) || '—',
                          })
                        : t('programs.structureMobilityMeta', {
                            duration:
                              formatDuration(section.videos[0].durationSeconds) || '—',
                          })}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          ) : null}

          {programComplete ? (
            <View style={styles.completeBanner}>
              <View style={styles.completeBannerText}>
                <Ionicons name="trophy-outline" size={22} color={colors.accentText} />
                <Text style={styles.completeBannerTitle}>{t('programs.programComplete')}</Text>
              </View>
              <Button
                title={t('programs.redoProgram')}
                onPress={handleRestartProgram}
                loading={restarting}
                variant="secondary"
                fullWidth
              />
            </View>
          ) : null}

          <View style={styles.sessionsList}>
            {sessionSections.map((section) =>
              section.videos.map((video, index) => (
                <SessionCard
                  key={video.id}
                  video={video}
                  completed={completedVideoIds.has(video.id)}
                  courseProgress={computeCourseProgress(video, runLogs)}
                  index={
                    section.type === 'complementary'
                      ? String.fromCharCode(65 + index)
                      : undefined
                  }
                  onPress={() => startSession(video.id)}
                />
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      backgroundColor: colors.background,
    },
    loading: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroWrap: {
      height: HERO_HEIGHT,
      backgroundColor: colors.surfaceMuted,
    },
    hero: {
      width: '100%',
      height: '100%',
    },
    back: {
      position: 'absolute',
      left: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.xs,
      paddingRight: spacing.md,
      paddingLeft: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.mediaBackButtonBg,
    },
    backIcon: {
      marginTop: 1,
    },
    backLabel: {
      ...typography.label,
      color: colors.text,
      fontSize: 16,
      lineHeight: 20,
    },
    sheet: {
      marginTop: -SHEET_OVERLAP,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    sheetHeader: {
      gap: spacing.sm,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      ...typography.h2,
      color: colors.text,
    },
    description: {
      ...typography.body,
      color: colors.textSecondary,
      marginTop: spacing.md,
      lineHeight: 24,
    },
    structure: {
      marginTop: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.md,
      ...shadows.sm,
    },
    structureItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    structureIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    structureLabel: { ...typography.label, color: colors.text },
    structureMeta: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginTop: 2,
    },
    sessionsList: {
      marginTop: spacing.lg,
    },
    completeBanner: {
      marginTop: spacing.lg,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      gap: spacing.md,
    },
    completeBannerText: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    completeBannerTitle: {
      ...typography.label,
      color: colors.text,
      flex: 1,
    },
    error: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorText: { color: colors.textSecondary },
  });
}
