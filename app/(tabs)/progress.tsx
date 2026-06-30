import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  InteractionManager,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Card, Chip } from '../../src/components/ui/Card';
import { TabBar } from '../../src/components/ui/TabBar';
import { ProgressBar } from '../../src/components/ui/ProgressBar';
import { ProgressMeasureSheet } from '../../src/components/progress/ProgressMeasureSheet';
import { ProgressPhotoGallery } from '../../src/components/progress/ProgressPhotoGallery';
import { setPendingAngleMeasure, consumePendingProgressView } from '../../src/lib/pendingAngleMeasure';
import { filterMeasurementsByPeriod } from '../../src/lib/progressPhotoFilter';
import { useProgressPhotoUrls } from '../../src/hooks/useProgressPhotoUrls';
import { useMethods } from '../../src/hooks/useContent';
import { useAuth } from '../../src/context/AuthContext';
import { useSubscription } from '../../src/context/SubscriptionContext';
import { api } from '../../src/services/api/client';
import { contentService } from '../../src/services/supabase/content';
import { formatDuration } from '../../src/lib/format';
import { formatWorkoutSummary } from '../../src/lib/workoutHistory';
import { ProgressMeasurement, SessionLog } from '../../src/types';
import { spacing, radius, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { getProgressPeriods } from '../../src/i18n';

type ProgressTab = 'courses' | 'stats';

type SessionWithMeta = SessionLog & { videoTitle?: string; sessionType?: 'signature' | 'complementary' | 'mobility' };

export default function ProgressScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, locale, dateLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isPremium } = useAuth();
  const { requirePremium } = useSubscription();
  const { methods, loading: methodsLoading } = useMethods();
  const [activeTab, setActiveTab] = useState<ProgressTab>('courses');
  const periods = useMemo(() => getProgressPeriods(locale), [locale]);

  const [sessions, setSessions] = useState<SessionWithMeta[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const [measurements, setMeasurements] = useState<ProgressMeasurement[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');

  const [sheetVisible, setSheetVisible] = useState(false);
  const lastSessionFetchRef = useRef<number>(0);

  const selectedMethod = methods.find((method) => method.id === selectedMethodId);

  useEffect(() => {
    if (methods.length === 0 || selectedMethodId) return;

    async function pickDefaultMethod() {
      if (user?.currentProgramId) {
        const program = await contentService.getProgramById(user.currentProgramId);
        if (program?.methodId && methods.some((method) => method.id === program.methodId)) {
          setSelectedMethodId(program.methodId);
          return;
        }
      }
      setSelectedMethodId(methods[0].id);
    }

    pickDefaultMethod();
  }, [methods, selectedMethodId, user?.currentProgramId]);

  // Reset all user-specific state when the logged-in user changes (e.g. logout → login)
  const prevUserIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (user?.id === prevUserIdRef.current) return;
    prevUserIdRef.current = user?.id;
    setSessions([]);
    setMeasurements([]);
    setSelectedMethodId(null);
    lastSessionFetchRef.current = 0;
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      api.progress.getMeasurements(user.id).then(setMeasurements);
      const view = consumePendingProgressView();
      if (view) {
        setActiveTab(view.tab);
        setSelectedMethodId(view.methodId);
      }
    }, [user?.id])
  );

  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      const now = Date.now();
      if (now - lastSessionFetchRef.current < 30_000 && sessions.length > 0) return;

      let cancelled = false;
      setLoadingSessions(true);

      api.sessions
        .getLogs(user.id)
        .then(async (logs) => {
          if (cancelled) return;
          const uniqueIds = [...new Set(logs.map((log) => log.videoId))];
          const videos = await contentService.getVideosByIds(uniqueIds, { includeUnpublished: true });
          if (cancelled) return;
          const byId = new Map(videos.map((video) => [video.id, video]));
          const enriched = logs.map((log) => ({
            ...log,
            videoTitle: byId.get(log.videoId)?.title ?? t('common.session'),
            sessionType: byId.get(log.videoId)?.type,
          }));
          lastSessionFetchRef.current = Date.now();
          setSessions(enriched);
        })
        .catch(() => {
          if (!cancelled) setSessions([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingSessions(false);
        });

      return () => {
        cancelled = true;
      };
    }, [t, sessions.length, user?.id])
  );

  const filtered = useMemo(() => {
    if (!selectedMethodId) return [];

    const byMethod = measurements
      .filter((m) => m.methodId === selectedMethodId && m.unit === 'deg')
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
    return filterMeasurementsByPeriod(byMethod, period);
  }, [measurements, selectedMethodId, period]);

  const photoUrls = useProgressPhotoUrls(filtered);

  const latest = filtered[filtered.length - 1];
  const first = filtered[0];
  const improvement = first && latest ? latest.value - first.value : 0;
  const maxVal = Math.max(...filtered.map((m) => m.value), 1);

  const totalMinutes = sessions.reduce((acc, s) => acc + Math.round(s.durationSeconds / 60), 0);

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + 120,
          paddingHorizontal: spacing.lg,
        }}
      >
        <ScreenHeader
          title={t('progress.title')}
          large
          right={
            isPremium ? (
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => setSheetVisible(true)}
                accessibilityLabel={t('progress.newMeasure')}
              >
                <Ionicons name="add" size={26} color={colors.textInverse} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => requirePremium('home')}
                accessibilityLabel={t('progress.newMeasure')}
              >
                <Ionicons name="lock-closed" size={22} color={colors.textInverse} />
              </TouchableOpacity>
            )
          }
        />

        <TabBar
          tabs={[
            { key: 'courses', label: t('progress.tabCourses') },
            { key: 'stats', label: t('progress.tabStats') },
          ]}
          active={activeTab}
          onChange={setActiveTab}
        />

        {activeTab === 'courses' ? (
          <View>
            <View style={styles.statsRow}>
              <Card elevated style={styles.statCard}>
                <Text style={styles.statValue}>{sessions.length}</Text>
                <Text style={styles.statLabel}>{t('progress.sessions')}</Text>
              </Card>
              <Card elevated style={styles.statCard}>
                <Text style={styles.statValue}>{totalMinutes}m</Text>
                <Text style={styles.statLabel}>{t('progress.totalTime')}</Text>
              </Card>
            </View>

            {loadingSessions ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
            ) : sessions.length === 0 ? (
              <Card elevated style={styles.emptyCard}>
                <Ionicons name="play-circle-outline" size={40} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>{t('progress.noCourses')}</Text>
                <Text style={styles.emptySub}>{t('progress.noCoursesSub')}</Text>
              </Card>
            ) : (
              sessions.map((session) => {
                const workoutSummary = formatWorkoutSummary(session.workoutSets ?? []);

                return (
                  <TouchableOpacity
                    key={session.id}
                    style={styles.courseItem}
                    onPress={() =>
                      router.push({
                        pathname: '/session-log/[id]',
                        params: { id: session.id },
                      })
                    }
                    activeOpacity={0.85}
                  >
                    <View style={styles.courseIcon}>
                      <Ionicons
                        name={
                          session.sessionType === 'complementary'
                            ? 'barbell-outline'
                            : session.sessionType === 'mobility'
                              ? 'body-outline'
                              : 'checkmark-circle'
                        }
                        size={22}
                        color={colors.accent}
                      />
                    </View>
                    <View style={styles.courseInfo}>
                      <Text style={styles.courseTitle} numberOfLines={1}>
                        {session.videoTitle}
                      </Text>
                      <Text style={styles.courseMeta}>
                        {format(new Date(session.completedAt), "d MMM yyyy · HH:mm", { locale: dateLocale })}
                        {' · '}
                        {formatDuration(session.durationSeconds)}
                      </Text>
                      {workoutSummary ? (
                        <Text style={styles.courseWorkout}>{workoutSummary}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        ) : !isPremium ? (
          <Card elevated style={styles.premiumGate}>
            <Ionicons name="lock-closed-outline" size={32} color={colors.accent} />
            <Text style={styles.premiumGateTitle}>{t('progress.statsPremiumTitle')}</Text>
            <Text style={styles.premiumGateSub}>{t('progress.statsPremiumSub')}</Text>
          </Card>
        ) : (
          <View>
            <View style={styles.segmented}>
              {periods.map((p) => (
                <Chip
                  key={p.key}
                  label={p.label}
                  active={period === p.key}
                  onPress={() => setPeriod(p.key as 'week' | 'month' | 'year')}
                />
              ))}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.typePicker}
              contentContainerStyle={styles.typePickerContent}
            >
              {methodsLoading ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                methods.map((method) => (
                  <Chip
                    key={method.id}
                    label={method.title}
                    active={selectedMethodId === method.id}
                    onPress={() => setSelectedMethodId(method.id)}
                  />
                ))
              )}
            </ScrollView>

            <Card elevated style={styles.summary}>
              <Text style={styles.summaryLabel}>{selectedMethod?.title ?? t('progress.tabStats')}</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryValue}>
                  {latest ? `${latest.value}°` : '—'}
                </Text>
                {improvement > 0 && (
                  <View style={styles.improvement}>
                    <Ionicons name="trending-up" size={18} color={colors.success} />
                    <Text style={styles.improvementText}>
                      +{improvement.toFixed(1)}°
                    </Text>
                  </View>
                )}
              </View>
              {latest && (
                <Text style={styles.summaryDate}>
                  {format(new Date(latest.recordedAt), 'd MMMM yyyy', { locale: dateLocale })}
                </Text>
              )}

              {filtered.length === 0 ? (
                <Text style={styles.emptyChart}>{t('progress.emptyChart')}</Text>
              ) : (
                <>
                  <View style={styles.chart}>
                    {filtered.map((m, i) => (
                      <View key={m.id} style={styles.barWrap}>
                        <View
                          style={[
                            styles.bar,
                            {
                              height: Math.max(24, (m.value / maxVal) * 120),
                              backgroundColor:
                                i === filtered.length - 1 ? colors.accent : colors.surfaceMuted,
                            },
                          ]}
                        />
                        <Text style={styles.barLabel}>
                          {format(new Date(m.recordedAt), 'd/M', { locale: dateLocale })}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <ProgressBar progress={filtered.length > 1 ? 0.65 : 0.2} height={10} />
                </>
              )}
            </Card>

            {filtered.some((m) => m.photoUrl) ? (
              <ProgressPhotoGallery
                measurements={filtered}
                photoUrls={photoUrls}
                heroMeasurement={latest}
              />
            ) : filtered.length > 0 ? (
              <Text style={styles.noPhotosHint}>{t('progress.noPhotosInPeriod')}</Text>
            ) : null}
          </View>
        )}
      </ScrollView>

      <ProgressMeasureSheet
        visible={sheetVisible && isPremium}
        onClose={() => setSheetVisible(false)}
        onPhotoReady={(presetKey, imageUri, methodId) => {
          setSheetVisible(false);
          setPendingAngleMeasure(presetKey, imageUri, methodId);
          InteractionManager.runAfterInteractions(() => {
            router.push({
              pathname: '/measure-angle',
              params: { preset: presetKey },
            });
          });
        }}
      />
    </>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    addBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
    statCard: { flex: 1, alignItems: 'center', paddingVertical: spacing.md },
    statValue: { ...typography.h2, color: colors.text, fontFamily: 'Satoshi-Bold' },
    statLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
    emptyCard: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
    emptyTitle: { ...typography.h3, color: colors.text },
    emptySub: { ...typography.bodySmall, color: colors.textMuted, textAlign: 'center' },
    courseItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
      ...shadows.sm,
    },
    courseIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.accentSubtle,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    courseInfo: { flex: 1 },
    courseTitle: { ...typography.label, color: colors.text },
    courseMeta: { ...typography.bodySmall, color: colors.textMuted, marginTop: 4 },
    courseWorkout: { ...typography.caption, color: colors.accent, marginTop: 4 },
    segmented: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    typePicker: { marginBottom: spacing.lg },
    typePickerContent: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    summary: { marginBottom: spacing.lg },
    summaryLabel: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
    summaryRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
    summaryValue: { ...typography.display, color: colors.text, fontSize: 36 },
    improvement: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    improvementText: { color: colors.success, fontFamily: 'Satoshi-Bold' },
    summaryDate: { ...typography.bodySmall, color: colors.textMuted, marginVertical: spacing.sm },
    emptyChart: {
      ...typography.bodySmall,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: spacing.xl,
    },
    chart: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-around',
      height: 140,
      marginVertical: spacing.md,
      paddingTop: spacing.sm,
    },
    barWrap: { alignItems: 'center', flex: 1 },
    bar: { width: 28, borderRadius: radius.sm, minHeight: 8 },
    barLabel: {
      ...typography.bodySmall,
      color: colors.textMuted,
      fontSize: 10,
      marginTop: spacing.xs,
    },
    noPhotosHint: {
      ...typography.bodySmall,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    premiumGate: {
      alignItems: 'center',
      paddingVertical: spacing.xl,
      gap: spacing.sm,
    },
    premiumGateTitle: { ...typography.h3, color: colors.text, textAlign: 'center' },
    premiumGateSub: {
      ...typography.bodySmall,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
    },
  });
}
