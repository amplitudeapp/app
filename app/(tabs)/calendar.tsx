import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsive } from '../../src/hooks/useResponsive';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isToday,
  addMonths,
  subMonths,
} from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Button } from '../../src/components/ui/Button';
import { AnimatedSelect } from '../../src/components/ui/AnimatedSelect';
import { ScheduleSessionSheet } from '../../src/components/calendar/ScheduleSessionSheet';
import { api } from '../../src/services/api/client';
import { useVideoTitleMap } from '../../src/hooks/useContent';
import { useAuth } from '../../src/context/AuthContext';
import { ScheduledSession, SessionLog } from '../../src/types';
import {
  hasCompletedSessionOnDate,
  sessionStreak,
  sessionsInMonth,
  sessionsInWeek,
} from '../../src/lib/calendarStats';
import { spacing, radius, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { openSession } from '../../src/navigation/sessionNavigation';
import { getWeekDayLabels } from '../../src/i18n';
import {
  cancelPlannedSessionReminder,
  syncPlannedSessionReminders,
} from '../../src/lib/scheduledSessionReminders';

export default function CalendarScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, locale, dateLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  const { user } = useAuth();
  const weekDayLabels = useMemo(() => getWeekDayLabels(locale), [locale]);

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledSession[]>([]);
  const [sheetVisible, setSheetVisible] = useState(false);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPadding = (monthStart.getDay() + 6) % 7;
  const paddedDays = [...Array(startPadding).fill(null), ...days];
  // Chunk into rows of exactly 7 so the grid stays aligned with the weekday
  // header. A %-width flexWrap grid rounded to 6 columns on some screens,
  // shifting every day one column right and leaving the Sunday column empty.
  const trailingPadding = (7 - (paddedDays.length % 7)) % 7;
  const gridDays = [...paddedDays, ...Array(trailingPadding).fill(null)];
  const weeks = Array.from({ length: gridDays.length / 7 }, (_, weekIndex) =>
    gridDays.slice(weekIndex * 7, weekIndex * 7 + 7)
  );

  const sessionVideoIds = useMemo(
    () => sessions.map((session) => session.videoId),
    [sessions]
  );
  const videoTitleById = useVideoTitleMap(sessionVideoIds);

  const loadCalendarData = useCallback(async () => {
    if (!user?.id) return;

    try {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const [logs, planned, prefs, upcoming] = await Promise.all([
        api.sessions.getLogs(user.id),
        // Fetch ALL planned sessions (not just the displayed month) so séances
        // scheduled for other months stay visible after a cold start — same as
        // the Home screen. Month filtering is done client-side below.
        api.sessions.getScheduled(user.id),
        api.notifications.getPreferences().catch(() => null),
        api.sessions.getScheduled(user.id, { from: todayStr }),
      ]);

      setSessions(logs);
      setScheduled(planned);

      try {
        await syncPlannedSessionReminders(upcoming, {
          enabled: prefs?.sessionReminders ?? true,
          copy: {
            title: t('calendar.plannedSessionNotifTitle'),
            bodyFor: (title) => t('calendar.plannedSessionNotifBody', { title }),
            bodyFallback: t('calendar.plannedSessionNotifBodyFallback'),
          },
        });
      } catch (error) {
        console.warn('[calendar] reminder sync failed', error);
      }
    } catch (error) {
      console.warn('[calendar] failed to load calendar data', error);
      setSessions([]);
    }
  }, [user?.id, t]);

  useFocusEffect(
    useCallback(() => {
      loadCalendarData();
    }, [loadCalendarData])
  );

  const sessionsForDate = sessions.filter((session) =>
    isSameDay(new Date(session.completedAt), selectedDate)
  );

  const dateKey = format(selectedDate, 'yyyy-MM-dd');

  const plannedForDate = scheduled.filter(
    (item) => item.status === 'planned' && item.scheduledDate === dateKey
  );

  const hasCompleted = (date: Date) => hasCompletedSessionOnDate(sessions, date);

  const hasPlanned = (date: Date) =>
    scheduled.some(
      (item) => item.status === 'planned' && item.scheduledDate === format(date, 'yyyy-MM-dd')
    );

  const handleRemovePlanned = (scheduledId: string) => {
    if (!user?.id) return;

    Alert.alert(t('calendar.removePlanned'), t('calendar.removeConfirm'), [
      { text: t('common.close'), style: 'cancel' },
      {
        text: t('calendar.removePlanned'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api.sessions.deleteScheduled(user.id, scheduledId);
            await cancelPlannedSessionReminder(scheduledId);
            loadCalendarData();
          } catch {
            Alert.alert(t('common.error'), t('calendar.removeFailed'));
          }
        },
      },
    ]);
  };

  const startPlannedSession = (item: ScheduledSession) => {
    openSession(item.videoId, { scheduledId: item.id, returnTo: '/(tabs)/calendar' });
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
      <ScreenHeader title={t('calendar.title')} large />

      <View style={styles.calendar}>
        <View style={styles.monthNav}>
          <TouchableOpacity
            onPress={() => setCurrentMonth(subMonths(currentMonth, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {format(currentMonth, 'MMMM yyyy', { locale: dateLocale })}
          </Text>
          <TouchableOpacity
            onPress={() => setCurrentMonth(addMonths(currentMonth, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekdays}>
          {weekDayLabels.map((dayLabel, index) => (
            <Text key={`${dayLabel}-${index}`} style={styles.weekday}>
              {dayLabel}
            </Text>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {weeks.map((week, weekIndex) => (
            <View key={`week-${weekIndex}`} style={styles.weekRow}>
              {week.map((day, dayIndex) => {
                const index = weekIndex * 7 + dayIndex;
                if (!day) return <View key={`empty-${index}`} style={styles.dayCell} />;

                const selected = isSameDay(day, selectedDate);
                const today = isToday(day);
                const completed = hasCompleted(day);
                const planned = hasPlanned(day);

                return (
                  <AnimatedSelect
                    key={day.toISOString()}
                    selected={selected}
                    selectionHaptic={!selected}
                    selectionPop={false}
                    style={styles.dayCell}
                    pressScale={0.92}
                    onPress={() => setSelectedDate(day)}
                  >
                    <View
                      style={[
                        styles.dayInner,
                        today && !selected && styles.dayToday,
                        selected && styles.daySelected,
                      ]}
                    >
                      <Text style={[styles.dayText, selected && styles.dayTextSelected]}>
                        {format(day, 'd')}
                      </Text>
                      {(planned || completed) && (
                        <View style={styles.dotRow}>
                          {planned ? (
                            <View
                              style={[
                                styles.plannedDot,
                                selected && styles.plannedDotSelected,
                              ]}
                            />
                          ) : null}
                          {completed ? <View style={styles.completedDot} /> : null}
                        </View>
                      )}
                    </View>
                  </AnimatedSelect>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.detail}>
        <Text style={styles.detailTitle}>
          {format(selectedDate, 'EEEE d MMMM', { locale: dateLocale })}
        </Text>

        {plannedForDate.length === 0 && sessionsForDate.length === 0 ? (
          <Text style={styles.emptyText}>{t('calendar.emptyDay')}</Text>
        ) : null}

        {plannedForDate.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.sessionItem}
            onPress={() => startPlannedSession(item)}
            onLongPress={() => handleRemovePlanned(item.id)}
            activeOpacity={0.85}
          >
            <View style={[styles.sessionIcon, styles.plannedIcon]}>
              <Ionicons name="calendar-outline" size={14} color={colors.textInverse} />
            </View>
            <View style={styles.sessionTextWrap}>
              <Text style={styles.sessionText}>{item.videoTitle}</Text>
              <Text style={styles.sessionMeta}>{t('calendar.planned')}</Text>
            </View>
            <Ionicons name="play-circle" size={22} color={colors.accentText} />
            {/* L'appui long reste, mais il ne se devinait pas : c'était le seul
                de l'app. Le bouton rend la suppression trouvable. */}
            <TouchableOpacity
              onPress={() => handleRemovePlanned(item.id)}
              style={styles.removeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('calendar.removePlanned')}
            >
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </TouchableOpacity>
        ))}

        {sessionsForDate.map((session) => (
          <View key={session.id} style={styles.sessionItem}>
            <View style={styles.sessionIcon}>
              <Ionicons name="checkmark" size={14} color={colors.textInverse} />
            </View>
            <View style={styles.sessionTextWrap}>
              <Text style={styles.sessionText}>
                {videoTitleById.get(session.videoId) ?? t('common.session')}
              </Text>
              <Text style={styles.sessionMeta}>
                {t('calendar.completed')} · {format(new Date(session.completedAt), 'HH:mm')}
              </Text>
            </View>
          </View>
        ))}

        <Button
          title={t('calendar.schedule')}
          onPress={() => setSheetVisible(true)}
          variant="secondary"
          fullWidth
          style={styles.scheduleBtn}
        />
      </View>

      <View style={styles.stats}>
        {[
          { value: String(sessionsInWeek(sessions)), label: t('calendar.thisWeek') },
          { value: String(sessionsInMonth(sessions, currentMonth)), label: t('calendar.thisMonth') },
          { value: String(sessionStreak(sessions)), label: t('calendar.streak') },
        ].map((stat) => (
          <View key={stat.label} style={styles.stat}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <ScheduleSessionSheet
        visible={sheetVisible}
        selectedDate={selectedDate}
        onClose={() => setSheetVisible(false)}
        onScheduled={(session) => {
          if (session) {
            const monthFrom = format(monthStart, 'yyyy-MM-dd');
            const monthTo = format(monthEnd, 'yyyy-MM-dd');
            if (
              session.scheduledDate >= monthFrom &&
              session.scheduledDate <= monthTo &&
              session.status === 'planned'
            ) {
              setScheduled((current) => {
                if (current.some((item) => item.id === session.id)) return current;
                return [...current, session].sort((a, b) =>
                  a.scheduledDate.localeCompare(b.scheduledDate)
                );
              });
            }
          }
          void loadCalendarData();
        }}
      />
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    calendar: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      ...shadows.md,
      marginBottom: spacing.lg,
    },
    monthNav: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    navBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthTitle: {
      ...typography.h3,
      color: colors.text,
      textTransform: 'capitalize',
    },
    weekdays: { flexDirection: 'row', marginBottom: spacing.sm },
    weekday: {
      flex: 1,
      textAlign: 'center',
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    daysGrid: {},
    weekRow: { flexDirection: 'row' },
    dayCell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xs,
    },
    dayInner: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    daySelected: {
      backgroundColor: colors.accent,
      ...shadows.accent,
    },
    dayToday: {
      borderWidth: 2,
      borderColor: colors.accentText,
    },
    dayText: {
      ...typography.label,
      color: colors.text,
      lineHeight: 18,
      textAlign: 'center',
    },
    dayTextSelected: { color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
    dotRow: {
      position: 'absolute',
      bottom: 5,
      flexDirection: 'row',
      gap: 3,
    },
    plannedDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.accent,
    },
    plannedDotSelected: {
      backgroundColor: colors.textInverse,
    },
    completedDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.success,
    },
    detail: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      ...shadows.sm,
    },
    detailTitle: {
      ...typography.label,
      color: colors.text,
      textTransform: 'capitalize',
      marginBottom: spacing.sm,
    },
    emptyText: { ...typography.bodySmall, color: colors.textMuted, marginBottom: spacing.sm },
    sessionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
      paddingVertical: spacing.xs,
    },
    sessionIcon: {
      width: 24,
      height: 24,
      borderRadius: radius.full,
      backgroundColor: colors.success,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plannedIcon: {
      backgroundColor: colors.accent,
    },
    sessionTextWrap: {
      flex: 1,
    },
    removeBtn: { padding: spacing.xs },
    sessionText: { ...typography.bodySmall, color: colors.text },
    sessionMeta: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    scheduleBtn: {
      marginTop: spacing.md,
    },
    stats: { flexDirection: 'row', gap: spacing.sm },
    stat: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      alignItems: 'center',
      ...shadows.sm,
    },
    statValue: { ...typography.h2, color: colors.accentText, fontFamily: 'Satoshi-Bold' },
    statLabel: {
      ...typography.bodySmall,
      color: colors.textMuted,
      fontSize: 11,
      marginTop: spacing.xs,
      textAlign: 'center',
    },
  });
}
