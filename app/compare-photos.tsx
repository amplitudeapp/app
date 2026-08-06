import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { useAuth } from '../src/context/AuthContext';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { api } from '../src/services/api/client';
import { formatAngle } from '../src/lib/angleMeasure';
import { resolveProgressPhotoUrls } from '../src/lib/progressPhotoUpload';
import { spacing, radius, typography } from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import type { ProgressMeasurement } from '../src/types';

/** Draws the recorded angle back onto the photo, when the points were saved. */
function AngleOverlay({ points, color }: { points: ProgressMeasurement['points']; color: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (!points) return null;

  const [a, b, c] = points;
  const toPixels = (point: { x: number; y: number }) => ({
    x: point.x * size.width,
    y: point.y * size.height,
  });
  const pa = toPixels(a);
  const pb = toPixels(b);
  const pc = toPixels(c);

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      pointerEvents="none"
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={color} strokeWidth={2} />
          <Line x1={pb.x} y1={pb.y} x2={pc.x} y2={pc.y} stroke={color} strokeWidth={2} />
          <Circle cx={pb.x} cy={pb.y} r={6} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}

function PhotoSlot({
  measurement,
  photoUrl,
  label,
  canGoBack,
  canGoForward,
  onPrevious,
  onNext,
}: {
  measurement: ProgressMeasurement;
  photoUrl?: string;
  label: string;
  canGoBack: boolean;
  canGoForward: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();

  const recordedAt = new Date(measurement.recordedAt).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={styles.slot}>
      <View style={styles.slotHeader}>
        <TouchableOpacity onPress={onPrevious} disabled={!canGoBack} hitSlop={8}>
          <Ionicons
            name="chevron-back"
            size={22}
            color={canGoBack ? colors.text : colors.borderSubtle}
          />
        </TouchableOpacity>
        <View style={styles.slotHeaderText}>
          <Text style={styles.slotLabel}>{label}</Text>
          <Text style={styles.slotDate}>{recordedAt}</Text>
        </View>
        <TouchableOpacity onPress={onNext} disabled={!canGoForward} hitSlop={8}>
          <Ionicons
            name="chevron-forward"
            size={22}
            color={canGoForward ? colors.text : colors.borderSubtle}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.photoWrapper}>
        {photoUrl ? (
          <>
            <Image source={{ uri: photoUrl }} style={styles.photo} resizeMode="cover" />
            <AngleOverlay points={measurement.points} color={colors.accent} />
          </>
        ) : (
          <View style={[styles.photo, styles.photoPlaceholder]}>
            <ActivityIndicator color={colors.accentText} />
          </View>
        )}
        <View style={styles.angleBadge}>
          <Text style={styles.angleBadgeText}>{formatAngle(measurement.value)}</Text>
        </View>
      </View>
    </View>
  );
}

export default function ComparePhotosScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams();
  const methodId = typeof params.methodId === 'string' ? params.methodId : undefined;

  const [measurements, setMeasurements] = useState<ProgressMeasurement[] | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  const [indexA, setIndexA] = useState(0);
  const [indexB, setIndexB] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    void api.progress
      .getMeasurements(user.id)
      .then((all) => {
        if (cancelled) return;
        // Oldest first so slot A is the "before" by default.
        const withPhotos = all
          .filter((m) => m.photoUrl && (!methodId || m.methodId === methodId))
          .sort(
            (left, right) =>
              new Date(left.recordedAt).getTime() - new Date(right.recordedAt).getTime()
          );
        setMeasurements(withPhotos);
        setIndexA(0);
        setIndexB(Math.max(0, withPhotos.length - 1));
      })
      .catch(() => {
        if (!cancelled) setMeasurements([]);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, methodId]);

  // Signed URLs expire, so they are resolved for the whole set at once.
  useEffect(() => {
    if (!measurements?.length) return;
    let cancelled = false;

    void resolveProgressPhotoUrls(measurements).then((map) => {
      if (!cancelled) setPhotoUrls(map);
    });

    return () => {
      cancelled = true;
    };
  }, [measurements]);

  const before = measurements?.[indexA];
  const after = measurements?.[indexB];

  const delta = useMemo(() => {
    if (!before || !after) return null;
    return Math.round((after.value - before.value) * 10) / 10;
  }, [before, after]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + spacing.xxl,
        paddingHorizontal: spacing.lg,
      }}
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </View>
      </TouchableOpacity>

      <ScreenHeader title={t('progress.compare.title')} large />

      {measurements === null ? (
        <ActivityIndicator color={colors.accentText} style={{ marginTop: spacing.xl }} />
      ) : measurements.length < 2 ? (
        <Text style={styles.empty}>{t('progress.compare.needTwo')}</Text>
      ) : (
        <>
          {delta !== null ? (
            <View style={styles.deltaBanner}>
              <Text style={styles.deltaValue}>
                {delta > 0 ? `+${formatAngle(delta)}` : formatAngle(delta)}
              </Text>
              <Text style={styles.deltaLabel}>{t('progress.compare.delta')}</Text>
            </View>
          ) : null}

          {before ? (
            <PhotoSlot
              measurement={before}
              photoUrl={photoUrls.get(before.id)}
              label={t('progress.compare.before')}
              canGoBack={indexA > 0}
              canGoForward={indexA < measurements.length - 1}
              onPrevious={() => setIndexA((index) => Math.max(0, index - 1))}
              onNext={() => setIndexA((index) => Math.min(measurements.length - 1, index + 1))}
            />
          ) : null}

          {after ? (
            <PhotoSlot
              measurement={after}
              photoUrl={photoUrls.get(after.id)}
              label={t('progress.compare.after')}
              canGoBack={indexB > 0}
              canGoForward={indexB < measurements.length - 1}
              onPrevious={() => setIndexB((index) => Math.max(0, index - 1))}
              onNext={() => setIndexB((index) => Math.min(measurements.length - 1, index + 1))}
            />
          ) : null}

          <Text style={styles.hint}>{t('progress.compare.hint')}</Text>
        </>
      )}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    back: { marginBottom: spacing.md },
    backCircle: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    empty: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: spacing.xl,
      textAlign: 'center',
    },
    deltaBanner: {
      marginTop: spacing.md,
      marginBottom: spacing.sm,
      paddingVertical: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      alignItems: 'center',
      ...shadows.sm,
    },
    deltaValue: {
      ...typography.h2,
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
    },
    deltaLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    slot: { marginTop: spacing.md },
    slotHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: spacing.xs,
    },
    slotHeaderText: { flex: 1, alignItems: 'center' },
    slotLabel: {
      ...typography.label,
      color: colors.textMuted,
    },
    slotDate: {
      ...typography.body,
      color: colors.text,
    },
    photoWrapper: {
      width: '100%',
      aspectRatio: 3 / 4,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
    },
    photo: { width: '100%', height: '100%' },
    photoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    angleBadge: {
      position: 'absolute',
      right: spacing.sm,
      bottom: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    angleBadgeText: {
      ...typography.label,
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    hint: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.md,
      textAlign: 'center',
    },
  });
}
