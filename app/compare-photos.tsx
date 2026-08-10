import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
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
import {
  ShareableComparison,
  SHAREABLE_OUTPUT,
  SHAREABLE_RATIO,
} from '../src/components/progress/ShareableComparison';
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
  const { t, dateLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams();
  const methodId = typeof params.methodId === 'string' ? params.methodId : undefined;

  const [measurements, setMeasurements] = useState<ProgressMeasurement[] | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  const [indexA, setIndexA] = useState(0);
  const [indexB, setIndexB] = useState(0);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const shareableRef = useRef<View>(null);
  // L'aperçu doit tenir ENTIER dans la zone qui lui reste : drawViewHierarchyInRect
  // ne dessine que ce qui est rendu, et tout débord serait absent de l'image.
  // La zone est mesurée plutôt qu'estimée — une constante se décale au moindre
  // changement de header ou de barre de boutons.
  const [previewArea, setPreviewArea] = useState({ width: 0, height: 0 });
  const previewWidth = Math.floor(
    Math.min(previewArea.width, previewArea.height * SHAREABLE_RATIO)
  );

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

  /**
   * Capture l'aperçu affiché, puis le partage ou l'enregistre.
   *
   * La vue capturée doit être RÉELLEMENT à l'écran : `drawViewHierarchyInRect`,
   * la méthode UIKit utilisée par view-shot, ne sait dessiner que ce que le
   * compositeur a rendu. Une vue en opacity 0 ou décalée hors champ échoue avec
   * « The view cannot be captured ». D'où l'aperçu en plein écran — qui a aussi
   * l'avantage de montrer au membre ce qu'il s'apprête à partager.
   *
   * L'autorisation photos n'est demandée qu'au moment d'enregistrer, jamais à
   * l'ouverture de l'écran.
   */
  async function exportImage(mode: 'share' | 'save') {
    if (!shareableRef.current || busy) return;

    setBusy(mode);
    try {
      // Laisse une frame au compositeur : l'aperçu vient d'être monté, et
      // capturer trop tôt donne une image vide.
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const uri = await captureRef(shareableRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        // Sortie fixe 1080×1920. L'aperçu est rendu au même ratio, donc c'est
        // une mise à l'échelle, jamais une déformation.
        width: SHAREABLE_OUTPUT.width,
        height: SHAREABLE_OUTPUT.height,
      });

      if (mode === 'save') {
        const permission = await MediaLibrary.requestPermissionsAsync(true);
        if (!permission.granted) {
          Alert.alert(t('progress.compare.saveDeniedTitle'), t('progress.compare.saveDeniedBody'));
          return;
        }
        await MediaLibrary.saveToLibraryAsync(uri);
        Alert.alert(t('progress.compare.savedTitle'), t('progress.compare.savedBody'));
        return;
      }

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t('common.error'), t('progress.compare.shareUnavailable'));
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch (error) {
      // Le message générique ne dit rien de la cause : sur un build TestFlight
      // c'est la seule trace exploitable, donc on la conserve.
      console.warn('[compare] export failed:', error);
      const detail = error instanceof Error ? error.message : String(error);
      Alert.alert(t('common.error'), `${t('progress.compare.exportFailed')}\n\n${detail}`);
    } finally {
      setBusy(null);
    }
  }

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

          {before && after ? (
            <TouchableOpacity
              style={styles.exportBtn}
              onPress={() => setPreviewOpen(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="image-outline" size={18} color={colors.textInverse} />
              <Text style={styles.exportBtnText}>{t('progress.compare.createImage')}</Text>
            </TouchableOpacity>
          ) : null}

          <Text style={styles.hint}>{t('progress.compare.hint')}</Text>
        </>
      )}

      <Modal
        visible={previewOpen && Boolean(before && after)}
        animationType="slide"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={[styles.previewRoot, { paddingTop: insets.top }]}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>{t('progress.compare.previewTitle')}</Text>
            <TouchableOpacity onPress={() => setPreviewOpen(false)} hitSlop={12}>
              <Ionicons name="close" size={26} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View
            style={styles.previewScroll}
            onLayout={(event) => setPreviewArea(event.nativeEvent.layout)}
          >
            {before && after && previewWidth > 0 ? (
              <View ref={shareableRef} collapsable={false}>
                <ShareableComparison
                  before={before}
                  after={after}
                  beforeUrl={photoUrls.get(before.id)}
                  afterUrl={photoUrls.get(after.id)}
                  delta={delta}
                  dateLocale={dateLocale}
                  beforeLabel={t('progress.compare.before')}
                  afterLabel={t('progress.compare.after')}
                  deltaLabel={t('progress.compare.delta')}
                  width={previewWidth}
                />
              </View>
            ) : null}
          </View>

          <View style={[styles.previewActions, { paddingBottom: insets.bottom + spacing.md }]}>
            <TouchableOpacity
              style={styles.exportBtn}
              onPress={() => void exportImage('share')}
              disabled={busy !== null}
              activeOpacity={0.85}
            >
              <Ionicons name="share-outline" size={18} color={colors.textInverse} />
              <Text style={styles.exportBtnText}>
                {busy === 'share' ? t('common.loading') : t('progress.compare.share')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.exportBtnSecondary}
              onPress={() => void exportImage('save')}
              disabled={busy !== null}
              activeOpacity={0.85}
            >
              <Ionicons name="download-outline" size={18} color={colors.text} />
              <Text style={styles.exportBtnSecondaryText}>
                {busy === 'save' ? t('common.loading') : t('progress.compare.save')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    exportBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    exportBtnText: { ...typography.label, color: colors.textInverse },
    exportBtnSecondary: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.md,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
    },
    exportBtnSecondaryText: { ...typography.label, color: colors.text },
    // Monté mais hors du viewport : captureRef a besoin d'une vue réellement
    // rendue, l'utilisateur n'a pas à la voir.
    previewRoot: { flex: 1, backgroundColor: colors.background },
    previewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    previewTitle: { ...typography.h3, color: colors.text },
    previewScroll: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    previewActions: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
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
