import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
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
import { resolveActiveProgramIds } from '../../src/lib/activePrograms';
import {
  getProgramComplementaryVideos,
  getProgramMobilityVideos,
  getProgramSignatureVideos,
} from '../../src/lib/programSessions';
import { formatDuration } from '../../src/lib/format';
import {
  computeProgramProgress,
  WEEKLY_SESSION_GOAL,
} from '../../src/lib/programProgress';
import { ScheduledSession, Video } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors, colorsDark } from '../../src/theme/colors';
import { shadowsDark } from '../../src/theme/shadows';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme, ThemeProvider } from '../../src/context/ThemeContext';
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
  const { sessionLogs, scheduledSessions } = useHomeSessionCache();
  const activeProgramIds = useMemo(() => resolveActiveProgramIds(user), [user]);
  const hasActivePrograms = activeProgramIds.length > 0;
  const primaryProgramId = activeProgramIds[activeProgramIds.length - 1] ?? '';
  const { program: primaryProgram, videos: primaryVideos } = useProgram(primaryProgramId);
  const primaryRunLogs = useProgramRunLogs(primaryProgramId, sessionLogs);

  const openSessionVideo = (video: Video, programId?: string) => {
    const returnTo = programId ? `/program/${programId}` : '/(tabs)';
    openSession(video.id, { returnTo });
  };

  const openMethod = (methodId: string) => {
    void navigateToMethod(methodId);
  };

  const progressStats = useMemo(() => {
    if (!primaryProgram || primaryVideos.length === 0) return null;
    return computeProgramProgress(primaryProgram, primaryVideos, primaryRunLogs);
  }, [primaryProgram, primaryVideos, primaryRunLogs]);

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

  const plannedSessions = useMemo(
    () =>
      scheduledSessions
        .filter((item) => item.status === 'planned')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [scheduledSessions]
  );

  const startPlannedSession = (item: ScheduledSession) => {
    openSession(item.videoId, { scheduledId: item.id, returnTo: '/(tabs)' });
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
          <ThemeProvider forcedMode="dark">
            <ActiveProgramSummaryCard
              programId={primaryProgramId}
              methods={methods}
              sessionLogs={sessionLogs}
              showResume
              onPress={() => router.push(`/program/${primaryProgramId}`)}
            />
          </ThemeProvider>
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
          <ThemeProvider forcedMode="dark">
            <Card elevated style={styles.scheduledCard}>
              {plannedSessions.slice(0, 3).map((item, index) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.scheduledRow, index > 0 && styles.scheduledRowBorderDark]}
                  onPress={() => startPlannedSession(item)}
                  activeOpacity={0.85}
                >
                  <View style={styles.scheduledIcon}>
                    <Ionicons name="calendar-outline" size={18} color={colorsDark.accentText} />
                  </View>
                  <View style={styles.scheduledInfo}>
                    <Text style={styles.scheduledTitleDark} numberOfLines={1}>
                      {item.videoTitle}
                    </Text>
                    <Text style={styles.scheduledMetaDark}>
                      {format(parseISO(item.scheduledDate), 'EEEE d MMMM', { locale: dateLocale })}
                      {' · '}
                      {t('calendar.planned')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colorsDark.textMuted} />
                </TouchableOpacity>
              ))}
            </Card>
          </ThemeProvider>
        </>
      ) : null}

      {hasActivePrograms && primaryProgramId ? (
        <ThemeProvider forcedMode="dark">
          <ActiveProgramWeekSessions
            programId={primaryProgramId}
            methods={methods}
            showHeading={false}
            sectionTitle={t('home.thisWeek')}
            sessionLogs={sessionLogs}
            onOpenSession={openSessionVideo}
          />
        </ThemeProvider>
      ) : (
        <ThemeProvider forcedMode="dark">
          <Card elevated style={styles.methodHint}>
            <Text style={styles.methodHintTitleDark}>{t('home.noActiveMethod')}</Text>
            <Text style={styles.methodHintTextDark}>{t('home.noActiveMethodDesc')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
              <Text style={{ ...typography.label, color: colorsDark.buttonTertiaryText }}>
                {t('home.chooseMethod')}
              </Text>
            </TouchableOpacity>
          </Card>
        </ThemeProvider>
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
          <View style={styles.statCardDark}>
            <Ionicons name="flame-outline" size={20} color={colorsDark.accentText} />
            <Text style={styles.statValueDark}>{progressStats?.totalProgramSessions ?? '—'}</Text>
            <Text style={styles.statLabelDark}>{t('home.sessions')}</Text>
          </View>
          <View style={styles.statCardDark}>
            <Ionicons name="time-outline" size={20} color={colorsDark.accentText} />
            <Text style={styles.statValueDark}>
              {progressStats && progressStats.averageDurationSeconds > 0
                ? formatDuration(progressStats.averageDurationSeconds)
                : signatureVideos[0] || mobilityVideos[0] || complementaries[0]
                  ? formatDuration(
                      signatureVideos[0]?.durationSeconds ??
                        mobilityVideos[0]?.durationSeconds ??
                        complementaries[0]?.durationSeconds ??
                        0
                    )
                  : '—'}
            </Text>
            <Text style={styles.statLabelDark}>{t('home.avgDuration')}</Text>
          </View>
          <View style={styles.statCardDark}>
            <Ionicons name="trophy-outline" size={20} color={colorsDark.accentText} />
            <Text style={styles.statValueDark}>
              {progressStats
                ? `${progressStats.sessionsThisWeek}/${WEEKLY_SESSION_GOAL}`
                : '—'}
            </Text>
            <Text style={styles.statLabelDark}>{t('home.thisWeekStat')}</Text>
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
  scheduledRowBorderDark: {
    borderTopWidth: 1,
    borderTopColor: colorsDark.borderSubtle,
  },
  scheduledIcon: {
    width: 32,
    alignItems: 'center',
  },
  scheduledInfo: { flex: 1, minWidth: 0 },
  scheduledTitle: { ...typography.label, color: colors.text },
  scheduledMeta: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2, textTransform: 'capitalize' },
  scheduledTitleDark: { ...typography.label, color: colorsDark.text },
  scheduledMetaDark: { ...typography.bodySmall, color: colorsDark.textMuted, marginTop: 2, textTransform: 'capitalize' },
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
  methodHintTitleDark: {
    ...typography.label,
    color: colorsDark.text,
  },
  methodHintTextDark: {
    ...typography.bodySmall,
    color: colorsDark.textSecondary,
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
  statCardDark: {
    flex: 1,
    backgroundColor: colorsDark.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
    ...shadowsDark.sm,
  },
  statValueDark: { ...typography.h3, color: colorsDark.text, fontFamily: 'Satoshi-Bold' },
  statLabelDark: { ...typography.bodySmall, color: colorsDark.textMuted, fontSize: 11 },
  });
}
