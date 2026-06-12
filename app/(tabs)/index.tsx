import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { AnimatedSelect } from '../../src/components/ui/AnimatedSelect';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, isSameDay } from 'date-fns';
import { WeekCompleteSheet } from '../../src/components/home/WeekCompleteSheet';
import { SessionCard } from '../../src/components/session/SessionCard';
import { ProgramCard } from '../../src/components/program/ProgramCard';
import { RingProgress } from '../../src/components/ui/ProgressBar';
import { Card } from '../../src/components/ui/Card';
import { useAuth } from '../../src/context/AuthContext';
import { useSubscription } from '../../src/context/SubscriptionContext';
import { usePrograms, useProgram, useVideos } from '../../src/hooks/useContent';
import { FREE_SIGNATURE_VIDEO_ID } from '../../src/constants/content';
import { isProgramLocked, isVideoLocked } from '../../src/lib/contentAccess';
import {
  getProgramComplementaryVideos,
  getProgramSessionVideos,
  getProgramSignatureVideos,
} from '../../src/lib/programSessions';
import { api } from '../../src/services/api/client';
import { formatDuration } from '../../src/lib/format';
import {
  computeProgramProgress,
  WEEKLY_SESSION_GOAL,
} from '../../src/lib/programProgress';
import { formatProgressSubtitle } from '../../src/i18n';
import {
  dateKey,
  getCurrentWeekDays,
  getTodayWeekIndex,
  groupLogsByDate,
} from '../../src/lib/weekDays';
import {
  markWeeklyCongratsShown,
  wasWeeklyCongratsShown,
} from '../../src/lib/weeklyCongrats';
import { SessionLog } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { getWeekDayLabels } from '../../src/i18n';

export default function HomeScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, locale, dateLocale } = useTranslation();
  const weekDayLabels = useMemo(() => getWeekDayLabels(locale), [locale]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isPremium } = useAuth();
  const { requirePremium } = useSubscription();
  const { programs } = usePrograms();
  const { videos: allVideos } = useVideos();
  const { program, videos } = useProgram(user?.currentProgramId ?? '');

  const freeCourse = allVideos.find((v) => v.id === FREE_SIGNATURE_VIDEO_ID);

  const openSession = (video: Video) => {
    if (isVideoLocked(video, isPremium) && !requirePremium('session')) return;
    router.push(`/session/${video.id}`);
  };

  const openProgram = (programId: string) => {
    const target = programs.find((p) => p.id === programId);
    if (target && isProgramLocked(target, isPremium) && !requirePremium('program')) return;
    router.push(`/program/${programId}`);
  };

  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const weekDays = useMemo(() => getCurrentWeekDays(), []);
  const [selectedDayIndex, setSelectedDayIndex] = useState(() =>
    getTodayWeekIndex(getCurrentWeekDays())
  );
  const [weekCompleteVisible, setWeekCompleteVisible] = useState(false);

  const loadSessionLogs = useCallback(() => {
    if (!user?.id) {
      setSessionLogs([]);
      return;
    }
    api.sessions.getLogs(user.id).then(setSessionLogs).catch(() => setSessionLogs([]));
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadSessionLogs();
    }, [loadSessionLogs])
  );

  const signatureVideos = program ? getProgramSignatureVideos(program, videos) : [];
  const complementaries = program ? getProgramComplementaryVideos(program, videos) : [];

  const progressStats =
    program && videos.length > 0
      ? computeProgramProgress(program, videos, sessionLogs)
      : null;

  const weekProgress = progressStats?.programProgress ?? 0;
  const progressSubtitle = progressStats
    ? formatProgressSubtitle(progressStats, t)
    : t('home.progressWeekSessions', { count: 0, goal: WEEKLY_SESSION_GOAL });

  const completedVideoIds = useMemo(() => {
    const logs = program
      ? sessionLogs.filter((l) => l.programId === program.id)
      : sessionLogs;
    return new Set(logs.map((l) => l.videoId));
  }, [sessionLogs, program?.id]);

  const weekLogs = useMemo(
    () =>
      program
        ? sessionLogs.filter((l) => l.programId === program.id)
        : sessionLogs,
    [sessionLogs, program?.id]
  );

  const logsByDate = useMemo(() => groupLogsByDate(weekLogs), [weekLogs]);

  const videoTitleById = useMemo(() => {
    const map = new Map<string, string>();
    videos.forEach((v) => map.set(v.id, v.title));
    return map;
  }, [videos]);

  const selectedDate = weekDays[selectedDayIndex] ?? new Date();
  const selectedDayLogs = logsByDate.get(dateKey(selectedDate)) ?? [];
  const todayIndex = getTodayWeekIndex(weekDays);

  const weekCourseIds = useMemo(() => {
    if (!program) return [];
    return getProgramSessionVideos(program, videos).map((video) => video.id);
  }, [program, videos]);

  const allWeekCoursesDone =
    weekCourseIds.length >= WEEKLY_SESSION_GOAL &&
    weekCourseIds.every((id) => completedVideoIds.has(id));

  useEffect(() => {
    let cancelled = false;

    async function maybeShowCongrats() {
      if (!program?.id || !allWeekCoursesDone) return;
      const alreadyShown = await wasWeeklyCongratsShown(program.id);
      if (cancelled || alreadyShown) return;
      setWeekCompleteVisible(true);
      await markWeeklyCongratsShown(program.id);
    }

    maybeShowCongrats();
    return () => {
      cancelled = true;
    };
  }, [program?.id, allWeekCoursesDone]);

  const handleCloseWeekComplete = () => setWeekCompleteVisible(false);

  return (
    <>
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + 120,
        paddingHorizontal: spacing.lg,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topBar}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.firstName?.charAt(0) ?? 'A'}</Text>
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

      {program && (
        <Card elevated style={styles.challengeCard}>
          <View style={styles.challengeRow}>
            <View style={styles.challengeText}>
              <Text style={styles.challengeLabel}>{t('home.monthlyGoal')}</Text>
              <Text style={styles.challengeTitle}>{program.title}</Text>
              <Text style={styles.challengeSub}>{progressSubtitle}</Text>
            </View>
            <RingProgress progress={weekProgress} size={72} />
          </View>
        </Card>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.weekPicker}
        contentContainerStyle={styles.weekPickerContent}
      >
        {weekDayLabels.map((dayLabel, i) => {
          const date = weekDays[i];
          const isToday = i === todayIndex;
          const isSelected = i === selectedDayIndex;
          const hasSession = (logsByDate.get(dateKey(date))?.length ?? 0) > 0;
          return (
            <View
              key={i}
              style={[
                styles.dayPillWrap,
                isToday && styles.dayPillWrapToday,
              ]}
            >
              <AnimatedSelect
                selected={isSelected}
                selectionPop={false}
                selectionHaptic={!isSelected}
                style={[
                  styles.dayPill,
                  isToday && styles.dayPillToday,
                  isSelected && !isToday && styles.dayPillSelected,
                ]}
                pressScale={0.97}
                onPress={() => setSelectedDayIndex(i)}
                accessibilityRole="button"
                accessibilityLabel={`${format(date, 'EEEE d MMMM', { locale: dateLocale })}${
                  hasSession ? t('home.sessionLogged') : ''
                }`}
                accessibilityState={{ selected: isSelected }}
              >
                <Text
                  style={[
                    styles.dayLabel,
                    isToday && styles.dayLabelActive,
                    isSelected && !isToday && styles.dayLabelSelected,
                  ]}
                >
                  {dayLabel}
                </Text>
                <Text
                  style={[
                    styles.dayNum,
                    isToday && styles.dayNumActive,
                    isSelected && !isToday && styles.dayNumSelected,
                  ]}
                >
                  {format(date, 'd')}
                </Text>
                {hasSession && <View style={styles.dayDot} />}
              </AnimatedSelect>
            </View>
          );
        })}
      </ScrollView>

      <Card elevated style={styles.dayDetail}>
        <Text style={styles.dayDetailTitle}>
          {format(selectedDate, 'EEEE d MMMM', { locale: dateLocale })}
          {isSameDay(selectedDate, new Date()) ? ` · ${t('common.today')}` : ''}
        </Text>
        {selectedDayLogs.length === 0 ? (
          <Text style={styles.dayDetailEmpty}>{t('home.noSessionDay')}</Text>
        ) : (
          selectedDayLogs.map((log, index) => (
            <TouchableOpacity
              key={log.id}
              style={[styles.dayDetailRow, index > 0 && styles.dayDetailRowBorder]}
              onPress={() =>
                router.push({
                  pathname: '/session-log/[id]',
                  params: { id: log.id },
                })
              }
              activeOpacity={0.85}
            >
              <View style={styles.dayDetailIcon}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              </View>
              <View style={styles.dayDetailInfo}>
                <Text style={styles.dayDetailSession} numberOfLines={1}>
                  {videoTitleById.get(log.videoId) ?? t('common.session')}
                </Text>
                <Text style={styles.dayDetailMeta}>
                  {format(new Date(log.completedAt), 'HH:mm', { locale: dateLocale })}
                  {' · '}
                  {formatDuration(log.durationSeconds)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))
        )}
      </Card>

      {!program && !isPremium && freeCourse ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.freeCourse')}</Text>
            <Text style={styles.sectionLink}>{t('home.noSubscription')}</Text>
          </View>
          <SessionCard
            video={freeCourse}
            completed={completedVideoIds.has(freeCourse.id)}
            onPress={() => openSession(freeCourse)}
          />
          <Card elevated style={styles.methodHint}>
            <Text style={styles.methodHintTitle}>{t('home.chooseMethodLater')}</Text>
            <Text style={styles.methodHintText}>{t('home.chooseMethodLaterDesc')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
              <Text style={styles.sectionLinkAccent}>{t('home.exploreMethods')}</Text>
            </TouchableOpacity>
          </Card>
        </>
      ) : null}

      {program ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.thisWeek')}</Text>
            <Text style={styles.sectionLink}>{t('home.maxSessions')}</Text>
          </View>

          {signatureVideos.map((video) => (
            <SessionCard
              key={video.id}
              video={video}
              completed={completedVideoIds.has(video.id)}
              locked={isVideoLocked(video, isPremium)}
              onPress={() => openSession(video)}
            />
          ))}
          {complementaries.map((video, i) => (
            <SessionCard
              key={video.id}
              video={video}
              index={String.fromCharCode(65 + i)}
              completed={completedVideoIds.has(video.id)}
              locked={isVideoLocked(video, isPremium)}
              onPress={() => openSession(video)}
            />
          ))}
        </>
      ) : isPremium ? (
        <Card elevated style={styles.methodHint}>
          <Text style={styles.methodHintTitle}>{t('home.noActiveMethod')}</Text>
          <Text style={styles.methodHintText}>{t('home.noActiveMethodDesc')}</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
            <Text style={styles.sectionLinkAccent}>{t('home.chooseMethod')}</Text>
          </TouchableOpacity>
        </Card>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('home.explore')}</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/programs')}>
          <Text style={styles.sectionLinkAccent}>{t('home.seeAll')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {programs.slice(0, 4).map((p) => (
          <ProgramCard
            key={p.id}
            program={p}
            horizontal
            locked={isProgramLocked(p, isPremium)}
            onPress={() => openProgram(p.id)}
          />
        ))}
      </ScrollView>

      {program && progressStats && (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="flame-outline" size={20} color={colors.accent} />
            <Text style={styles.statValue}>{progressStats.totalProgramSessions}</Text>
            <Text style={styles.statLabel}>{t('home.sessions')}</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="time-outline" size={20} color={colors.accent} />
            <Text style={styles.statValue}>
              {progressStats.averageDurationSeconds > 0
                ? formatDuration(progressStats.averageDurationSeconds)
                : signatureVideos[0] || complementaries[0]
                  ? formatDuration(
                      signatureVideos[0]?.durationSeconds ??
                        complementaries[0]?.durationSeconds ??
                        0
                    )
                  : '—'}
            </Text>
            <Text style={styles.statLabel}>{t('home.avgDuration')}</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="trophy-outline" size={20} color={colors.accent} />
            <Text style={styles.statValue}>
              {progressStats.sessionsThisWeek}/{WEEKLY_SESSION_GOAL}
            </Text>
            <Text style={styles.statLabel}>{t('home.thisWeekStat')}</Text>
          </View>
        </View>
      )}

    </ScrollView>

    <WeekCompleteSheet
      visible={weekCompleteVisible}
      firstName={user?.firstName}
      onClose={handleCloseWeekComplete}
    />
    </>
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
  challengeCard: { marginBottom: spacing.lg },
  challengeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  challengeText: { flex: 1 },
  challengeLabel: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.xs },
  challengeTitle: { ...typography.h2, color: colors.text },
  challengeSub: { ...typography.bodySmall, color: colors.textSecondary, marginVertical: spacing.sm },
  weekPicker: {
    marginBottom: spacing.lg,
    marginHorizontal: -spacing.lg,
    overflow: 'visible',
  },
  weekPickerContent: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  dayPillWrap: {
    marginRight: spacing.sm,
    borderRadius: radius.lg,
  },
  dayPillWrapToday: {
    ...shadows.accent,
    borderRadius: radius.lg,
  },
  dayPill: {
    width: 52,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillToday: {
    backgroundColor: colors.accent,
  },
  dayPillSelected: {
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  dayLabel: { ...typography.caption, color: colors.textMuted, fontSize: 10 },
  dayLabelActive: { color: colors.textInverse },
  dayLabelSelected: { color: colors.accent, fontFamily: 'Satoshi-Bold' },
  dayNum: { ...typography.h3, color: colors.text, marginTop: 4 },
  dayNumActive: { color: colors.textInverse },
  dayNumSelected: { color: colors.accent },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.success,
    marginTop: spacing.xs,
  },
  dayDetail: {
    marginBottom: spacing.lg,
    padding: spacing.md,
  },
  dayDetailTitle: {
    ...typography.label,
    color: colors.text,
    textTransform: 'capitalize',
    marginBottom: spacing.sm,
  },
  dayDetailEmpty: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
  dayDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  dayDetailRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  dayDetailIcon: {
    width: 32,
    alignItems: 'center',
  },
  dayDetailInfo: { flex: 1, minWidth: 0 },
  dayDetailSession: { ...typography.label, color: colors.text },
  dayDetailMeta: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },
  sectionTitle: { ...typography.h2, color: colors.text },
  sectionLink: { ...typography.bodySmall, color: colors.textMuted },
  sectionLinkAccent: { ...typography.label, color: colors.accent },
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
