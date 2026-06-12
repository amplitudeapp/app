import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { fr } from 'date-fns/locale';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Chip } from '../../src/components/ui/Card';
import { AnimatedSelect } from '../../src/components/ui/AnimatedSelect';
import { api } from '../../src/services/api/client';
import { SessionLog } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const VIEWS = ['Semaine', 'Mois'];

export default function CalendarScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState('Mois');

  useEffect(() => {
    api.sessions.getLogs().then(setSessions);
  }, []);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPadding = (monthStart.getDay() + 6) % 7;
  const paddedDays = [...Array(startPadding).fill(null), ...days];

  const sessionsForDate = sessions.filter((s) =>
    isSameDay(new Date(s.completedAt), selectedDate)
  );

  const hasSession = (date: Date) =>
    sessions.some((s) => isSameDay(new Date(s.completedAt), date));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + 120,
        paddingHorizontal: spacing.lg,
      }}
    >
      <ScreenHeader title="Calendrier" large />

      <View style={styles.segmented}>
        {VIEWS.map((v) => (
          <Chip key={v} label={v} active={view === v} onPress={() => setView(v)} />
        ))}
      </View>

      <View style={styles.calendar}>
        <View style={styles.monthNav}>
          <TouchableOpacity
            onPress={() => setCurrentMonth(subMonths(currentMonth, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {format(currentMonth, 'MMMM yyyy', { locale: fr })}
          </Text>
          <TouchableOpacity
            onPress={() => setCurrentMonth(addMonths(currentMonth, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekdays}>
          {WEEKDAYS.map((d, i) => (
            <Text key={i} style={styles.weekday}>{d}</Text>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {paddedDays.map((day, i) => {
            if (!day) return <View key={`empty-${i}`} style={styles.dayCell} />;

            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            const completed = hasSession(day);

            return (
              <AnimatedSelect
                key={day.toISOString()}
                selected={selected}
                selectionHaptic={!selected}
                style={[styles.dayCell, today && !selected && styles.dayToday]}
                selectedStyle={styles.daySelected}
                pressScale={0.88}
                onPress={() => setSelectedDate(day)}
              >
                <Text style={[styles.dayText, selected && styles.dayTextSelected]}>
                  {format(day, 'd')}
                </Text>
                {completed && <View style={styles.sessionDot} />}
              </AnimatedSelect>
            );
          })}
        </View>
      </View>

      <View style={styles.detail}>
        <Text style={styles.detailTitle}>
          {format(selectedDate, 'EEEE d MMMM', { locale: fr })}
        </Text>
        {sessionsForDate.length === 0 ? (
          <Text style={styles.emptyText}>Aucune séance enregistrée.</Text>
        ) : (
          sessionsForDate.map((s) => (
            <View key={s.id} style={styles.sessionItem}>
              <View style={styles.sessionIcon}>
                <Ionicons name="checkmark" size={14} color={colors.textInverse} />
              </View>
              <Text style={styles.sessionText}>
                Séance terminée · {format(new Date(s.completedAt), 'HH:mm')}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.stats}>
        {[
          { value: '2', label: 'Cette semaine' },
          { value: '8', label: 'Ce mois' },
          { value: '4', label: 'Streak' },
        ].map((stat) => (
          <View key={stat.label} style={styles.stat}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  segmented: { flexDirection: 'row', marginBottom: spacing.lg },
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
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: `${100 / 7}%` as unknown as number,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: {
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    ...shadows.accent,
  },
  dayToday: {
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radius.full,
  },
  dayText: { ...typography.label, color: colors.text },
  dayTextSelected: { color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
  sessionDot: {
    position: 'absolute',
    bottom: 6,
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
  emptyText: { ...typography.bodySmall, color: colors.textMuted },
  sessionItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  sessionIcon: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionText: { ...typography.bodySmall, color: colors.textSecondary },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: 'center',
    ...shadows.sm,
  },
  statValue: { ...typography.h2, color: colors.accent, fontFamily: 'Satoshi-Bold' },
  statLabel: {
    ...typography.bodySmall,
    color: colors.textMuted,
    fontSize: 11,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  });
}
