import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsive } from '../../src/hooks/useResponsive';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { ActiveProgramSummaryCard } from '../../src/components/home/ActiveProgramCard';
import { ActiveProgramWeekSessions } from '../../src/components/home/ActiveProgramWeekSessions';
import { ProgramCard } from '../../src/components/program/ProgramCard';
import { Card } from '../../src/components/ui/Card';
import { RemoteImage } from '../../src/components/ui/RemoteImage';
import { useAuth } from '../../src/context/AuthContext';
import { useMethods, useProgram } from '../../src/hooks/useContent';
import { useHomeSessionCache } from '../../src/hooks/useHomeSessionCache';
import { useProgramRunLogs } from '../../src/hooks/useProgramRunLogs';
import { openSession } from '../../src/navigation/sessionNavigation';
import { openMethod as navigateToMethod } from '../../src/navigation/methodNavigation';
import { methodToCardProgram } from '../../src/lib/mappers';
import { splitScheduledSessions } from '../../src/lib/scheduledSessions';
import { refreshHomeSessionCache } from '../../src/lib/homeSessionCache';
import { cancelPlannedSessionReminder } from '../../src/lib/scheduledSessionReminders';
import { api } from '../../src/services/api/client';
import { resolveActiveProgramIds } from '../../src/lib/activePrograms';
import {
  getProgramComplementaryVideos,
  getProgramMobilityVideos,
  getProgramSignatureVideos,
} from '../../src/lib/programSessions';
import { formatDuration } from '../../src/lib/format';
import {
  computeOverallSessionStats,
  computeProgramProgress,
  WEEKLY_SESSION_GOAL,
} from '../../src/lib/programProgress';
import { ScheduledSession, Video } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';

export default function HomeScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, dateLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  const { user } = useAuth();
  const { methods, loading: methodsLoading } = useMethods();
  const { sessionLogs, scheduledSessions, isReady: logsReady } = useHomeSessionCache();
  const activeProgramIds = useMemo(() => resolveActiveProgramIds(user), [user]);
  const hasActivePrograms = activeProgramIds.length > 0;
  const primaryProgramId = activeProgramIds[activeProgramIds.length - 1] ?? '';
  const { program: primaryProgram, videos: primaryVideos } = useProgram(primaryProgramId);
  const { runLogs: primaryRunLogs, ready: runLogsReady } = useProgramRunLogs(
    primaryProgramId,
    sessionLogs
  );

  const openSessionVideo = (video: Video, programId?: string) => {
    const returnTo = programId ? `/program/${programId}` : '/(tabs)';
    openSession(video.id, { returnTo });
  };

  const openMethod = (methodId: string) => {
    void navigateToMethod(methodId);
  };

  // Stay null until the logs are actually loaded: computing with an empty list
  // would render a confident 0 while the data is still on its way.
  const progressStats = useMemo(() => {
    if (!logsReady || !runLogsReady) return null;
    if (!primaryProgram || primaryVideos.length === 0) return null;
    return computeProgramProgress(primaryProgram, primaryVideos, primaryRunLogs);
  }, [logsReady, runLogsReady, primaryProgram, primaryVideos, primaryRunLogs]);

  // Tiles count every session, like the Stats tab — the client reported the two
  // screens showing different numbers for the same data.
  const overallStats = useMemo(
    () => (logsReady ? computeOverallSessionStats(sessionLogs) : null),
    [logsReady, sessionLogs]
  );

  const signatureVideos = useMemo(
    () => (primaryProgram ? getProgramSignatureVideos(primaryProgram, primaryVideos) : []),
    [primaryProgram, primaryVideos]
  );
  const mobilityVideos = useMemo(
    () => (primaryProgram ? getProgramMobilityVideos(primaryProgram, primaryVideos) : []),
    [primaryProgram, primaryVideos]
  );
  const complementaries = useMemo(
    () => (primaryProgram ? getProgramComplementaryVideos(primaryProgram, primaryVideos) : []),
    [primaryProgram, primaryVideos]
  );

  // Deux listes distinctes : trier toutes les séances par date et garder les
  // premières faisait remonter juillet indéfiniment chez un membre qui avait
  // planifié puis rien fait.
  // Au-delà de deux semaines, un rappel n'aide plus personne : il pèse. La
  // séance reste dans le calendrier à sa date, rien n'est effacé.
  const { overdue, upcoming } = useMemo(
    () => splitScheduledSessions(scheduledSessions, new Date(), { maxOverdueDays: 14 }),
    [scheduledSessions]
  );
  // Deux rappels au maximum : au-delà, la liste décourage plus qu'elle n'aide.
  const plannedSessions = useMemo(
    () => [...overdue.slice(0, 2), ...upcoming.slice(0, 3)],
    [overdue, upcoming]
  );
  const overdueIds = useMemo(() => new Set(overdue.map((s) => s.id)), [overdue]);

  const startPlannedSession = (item: ScheduledSession) => {
    openSession(item.videoId, { scheduledId: item.id, returnTo: '/(tabs)' });
  };

  const confirmRemovePlanned = (scheduledId: string) => {
    if (!user?.id) return;

    Alert.alert(t('calendar.removePlanned'), t('calendar.removeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('calendar.removePlanned'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api.sessions.deleteScheduled(user.id, scheduledId);
            await cancelPlannedSessionReminder(scheduledId);
            await refreshHomeSessionCache(user.id);
          } catch {
            Alert.alert(t('common.error'), t('calendar.removeFailed'));
          }
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: isTablet ? spacing.xl : insets.bottom + 120,
        paddingHorizontal: spacing.lg,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topBar}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            {user?.avatarUrl ? (
              <RemoteImage uri={user.avatarUrl} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{user?.firstName?.charAt(0) ?? 'A'}</Text>
            )}
          </View>
          <Text style={styles.greeting}>
            {t('home.greeting', { name: user?.firstName ?? t('common.athlete') })}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => router.push('/profile')}
          accessibilityLabel={t('common.profile')}
        >
          <Ionicons name="person-outline" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      {hasActivePrograms && primaryProgramId ? (
        <View style={styles.currentProgramSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.currentMethod')}</Text>
            {activeProgramIds.length > 1 ? (
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/programs?tab=inProgress')}
              >
                <Text style={styles.sectionLinkAccent}>{t('home.seeAllActive')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <ActiveProgramSummaryCard
            programId={primaryProgramId}
            methods={methods}
            sessionLogs={sessionLogs}
            showResume
            onPress={() => router.push(`/program/${primaryProgramId}`)}
          />
        </View>
      ) : null}

      {plannedSessions.length > 0 ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.scheduledSessions')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/calendar')}>
              <Text style={styles.sectionLinkAccent}>{t('home.seeAll')}</Text>
            </TouchableOpacity>
          </View>
          <Card elevated style={styles.scheduledCard}>
            {plannedSessions.map((item, index) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.scheduledRow, index > 0 && styles.scheduledRowBorder]}
                onPress={() => startPlannedSession(item)}
                activeOpacity={0.85}
              >
                {/* Même icône, même couleur qu'une séance à venir : une séance
                    passée se constate, elle n'a pas à alerter. La date suffit à
                    la situer. */}
                <View style={styles.scheduledIcon}>
                  <Ionicons name="calendar-outline" size={18} color={colors.accentText} />
                </View>
                <View style={styles.scheduledInfo}>
                  <Text style={styles.scheduledTitle} numberOfLines={1}>
                    {item.videoTitle}
                  </Text>
                  <Text style={styles.scheduledMeta}>
                    {format(parseISO(item.scheduledDate), 'EEEE d MMMM', { locale: dateLocale })}
                    {' · '}
                    {overdueIds.has(item.id) ? t('home.sessionOverdue') : t('calendar.planned')}
                  </Text>
                </View>
                {overdueIds.has(item.id) ? (
                  <TouchableOpacity
                    onPress={() => confirmRemovePlanned(item.id)}
                    style={styles.scheduledRemove}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('calendar.removePlanned')}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            ))}
          </Card>
        </>
      ) : null}

      {hasActivePrograms && primaryProgramId ? (
        <ActiveProgramWeekSessions
          programId={primaryProgramId}
          methods={methods}
          showHeading={false}
          sectionTitle={t('home.thisWeek')}
          sessionLogs={sessionLogs}
          onOpenSession={openSessionVideo}
        />
      ) : (
        <Card elevated style={styles.methodHint}>
          <Text style={styles.methodHintTitle}>{t('home.noActiveMethod')}</Text>
          <Text style={styles.methodHintText}>{t('home.noActiveMethodDesc')}</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
            <Text style={styles.sectionLinkAccent}>{t('home.chooseMethod')}</Text>
          </TouchableOpacity>
        </Card>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('home.explore')}</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
          <Text style={styles.sectionLinkAccent}>{t('home.seeAll')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.exploreCarousel}
        contentContainerStyle={styles.exploreCarouselContent}
      >
        {methodsLoading && methods.length === 0 ? (
          <Text style={styles.exploreLoading}>{t('common.loading')}</Text>
        ) : (
          methods.slice(0, 4).map((m) => (
            <ProgramCard
              key={m.id}
              program={methodToCardProgram(m)}
              horizontal
              hideDuration
              onPress={() => openMethod(m.id)}
            />
          ))
        )}
      </ScrollView>

      {hasActivePrograms && primaryProgramId ? (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="flame-outline" size={20} color={colors.accentText} />
            <Text style={styles.statValue}>{overallStats?.totalSessions ?? '—'}</Text>
            <Text style={styles.statLabel}>{t('home.sessions')}</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="time-outline" size={20} color={colors.accentText} />
            <Text style={styles.statValue}>
              {/* Never substitute a video's own duration for a missing average:
                  it made the tile look like it changed on its own. */}
              {overallStats && overallStats.averageDurationSeconds > 0
                ? formatDuration(overallStats.averageDurationSeconds) || '—'
                : '—'}
            </Text>
            <Text style={styles.statLabel}>{t('home.avgDuration')}</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="trophy-outline" size={20} color={colors.accentText} />
            <Text style={styles.statValue}>
              {overallStats
                ? `${overallStats.sessionsThisWeek}/${WEEKLY_SESSION_GOAL}`
                : '—'}
            </Text>
            <Text style={styles.statLabel}>{t('home.thisWeekStat')}</Text>
          </View>
        </View>
      ) : null}

    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
  },
  avatarText: { ...typography.h3, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
  greeting: { ...typography.h3, color: colors.text },
  profileBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  currentProgramSection: {
    marginBottom: spacing.sm,
  },
  scheduledCard: {
    marginBottom: spacing.lg,
    padding: spacing.md,
  },
  scheduledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  scheduledRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  scheduledIcon: {
    width: 32,
    alignItems: 'center',
  },
  scheduledInfo: { flex: 1, minWidth: 0 },
  scheduledTitle: { ...typography.label, color: colors.text },
  scheduledMeta: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2, textTransform: 'capitalize' },
  scheduledRemove: { padding: spacing.xs },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },
  sectionTitle: { ...typography.h2, color: colors.text },
  sectionLink: { ...typography.bodySmall, color: colors.textMuted },
  sectionLinkAccent: { ...typography.label, color: colors.buttonTertiaryText },
  methodHint: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  methodHintTitle: {
    ...typography.label,
    color: colors.text,
  },
  methodHintText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  exploreCarousel: {
    minHeight: 220,
    marginBottom: spacing.xs,
  },
  exploreCarouselContent: {
    minHeight: 220,
  },
  exploreLoading: {
    ...typography.body,
    color: colors.textSecondary,
    paddingVertical: spacing.xl,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
    ...shadows.sm,
  },
  statValue: { ...typography.h3, color: colors.text, fontFamily: 'Satoshi-Bold' },
  statLabel: { ...typography.bodySmall, color: colors.textMuted, fontSize: 11 },
  });
}
