import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Dimensions,
} from 'react-native';
import { Alert } from 'react-native';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api/client';
import { shareProgressPhotoToCommunity } from '../../lib/communityPhotoShare';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProgressMeasurement } from '../../types';
import { formatAngle } from '../../lib/angleMeasure';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH * 0.42;

type Props = {
  measurements: ProgressMeasurement[];
  photoUrls: Map<string, string>;
  heroMeasurement?: ProgressMeasurement;
  /** Prévient l'écran parent qu'une mesure a disparu, pour qu'il rafraîchisse. */
  onDeleted?: (measurementId: string) => void;
};

export function ProgressPhotoGallery({
  measurements,
  photoUrls,
  heroMeasurement,
  onDeleted,
}: Props) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, dateLocale } = useTranslation();
  const insets = useSafeAreaInsets();
  const [viewer, setViewer] = useState<ProgressMeasurement | null>(null);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const { user } = useAuth();

  /**
   * Suppression irréversible : on la fait confirmer, jamais en un seul geste.
   *
   * Si la photo a été publiée, on ne décide pas à la place du membre : retirer
   * une mesure privée ne doit pas dépublier un post — avec ses commentaires et
   * ses likes — sans qu'il l'ait demandé. On propose, il choisit.
   */
  async function confirmDelete(measurement: ProgressMeasurement) {
    if (deleting) return;

    const postId = user?.id
      ? await api.community.findPostForMeasurement(user.id, measurement.id).catch(() => null)
      : null;

    if (!postId) {
      Alert.alert(t('progress.deleteConfirmTitle'), t('progress.deleteConfirmBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('progress.deleteConfirmAction'),
          style: 'destructive',
          onPress: () => void remove(measurement),
        },
      ]);
      return;
    }

    Alert.alert(t('progress.deleteConfirmTitle'), t('progress.deleteSharedBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('progress.deleteMeasurementOnly'),
        onPress: () => void remove(measurement),
      },
      {
        text: t('progress.deleteBoth'),
        style: 'destructive',
        onPress: () => void remove(measurement, postId),
      },
    ]);
  }

  async function remove(measurement: ProgressMeasurement, postId?: string) {
    if (deleting) return;

    setDeleting(true);
    try {
      if (postId && user?.id) {
        await api.community.deletePost(user.id, postId);
      }
      await api.progress.deleteMeasurement(measurement.id);
      setViewer(null);
      onDeleted?.(measurement.id);
    } catch {
      Alert.alert(t('common.error'), t('progress.deleteFailed'));
    } finally {
      setDeleting(false);
    }
  }

  /**
   * Body photos are private by default: sharing is always an explicit,
   * per-photo decision, never automatic.
   */
  function confirmShare(measurement: ProgressMeasurement) {
    Alert.alert(
      t('progress.shareConfirmTitle'),
      t('progress.shareConfirmBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('progress.shareConfirmAction'), onPress: () => void share(measurement) },
      ]
    );
  }

  async function share(measurement: ProgressMeasurement) {
    if (!user?.id || !measurement.photoUrl || sharing) return;

    setSharing(true);
    try {
      const publicUrl = await shareProgressPhotoToCommunity(user.id, measurement.photoUrl);
      await api.community.createPost(
        user.id,
        t('progress.shareCaption', {
          angle: formatAngle(measurement.value),
          label: measurement.label,
        }),
        // Le lien sert à proposer de retirer la publication le jour où la
        // mesure est supprimée.
        { imageUrl: publicUrl, measurementId: measurement.id }
      );
      setViewer(null);
      Alert.alert(t('progress.shareDoneTitle'), t('progress.shareDoneBody'));
    } catch (error) {
      console.warn('[community] photo share failed', error);
      Alert.alert(t('common.error'), t('progress.shareFailed'));
    } finally {
      setSharing(false);
    }
  }

  const withPhotos = measurements
    .filter((m) => m.photoUrl && photoUrls.has(m.id))
    .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());

  if (withPhotos.length === 0) return null;

  const hero = heroMeasurement && photoUrls.has(heroMeasurement.id)
    ? heroMeasurement
    : withPhotos[0];
  const heroUrl = hero ? photoUrls.get(hero.id) : null;

  function openViewer(measurement: ProgressMeasurement) {
    if (photoUrls.has(measurement.id)) setViewer(measurement);
  }

  return (
    <>
      {withPhotos.length >= 2 ? (
        <TouchableOpacity
          style={styles.compareLink}
          onPress={() =>
            router.push({
              pathname: '/compare-photos',
              params: hero?.methodId ? { methodId: hero.methodId } : undefined,
            })
          }
          activeOpacity={0.8}
        >
          <Ionicons name="git-compare-outline" size={18} color={colors.accentText} />
          <Text style={styles.compareLinkText}>{t('progress.compare.open')}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}

      {hero && heroUrl ? (
        <TouchableOpacity
          style={styles.heroWrap}
          activeOpacity={0.9}
          onPress={() => openViewer(hero)}
          accessibilityLabel={t('progress.photoTapToView')}
        >
          <Image source={{ uri: heroUrl }} style={styles.heroImage} resizeMode="cover" />
          <View style={styles.heroOverlay}>
            <Text style={styles.heroLabel}>{t('progress.photoLatest')}</Text>
            <View style={styles.heroMeta}>
              <Text style={styles.heroAngle}>{formatAngle(hero.value)}</Text>
              <Text style={styles.heroDate}>
                {format(new Date(hero.recordedAt), 'd MMMM yyyy', { locale: dateLocale })}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      ) : null}

      {withPhotos.length > 1 ? (
        <View style={styles.gallerySection}>
          <Text style={styles.galleryTitle}>{t('progress.photoGallery')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.galleryRow}
          >
            {withPhotos.map((m) => {
              const uri = photoUrls.get(m.id)!;
              return (
                <TouchableOpacity
                  key={m.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => openViewer(m)}
                >
                  <Image source={{ uri }} style={styles.cardImage} resizeMode="cover" />
                  <View style={styles.cardFooter}>
                    <Text style={styles.cardAngle}>{formatAngle(m.value)}</Text>
                    <Text style={styles.cardDate}>
                      {format(new Date(m.recordedAt), 'd/M/yy', { locale: dateLocale })}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Modal visible={viewer !== null} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={[styles.viewerRoot, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Pressable style={styles.viewerBackdrop} onPress={() => setViewer(null)} />
          <View style={styles.viewerHeader}>
            <TouchableOpacity onPress={() => setViewer(null)} hitSlop={12}>
              <Ionicons name="close" size={28} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {viewer && photoUrls.get(viewer.id) ? (
            <>
              <Image
                source={{ uri: photoUrls.get(viewer.id)! }}
                style={styles.viewerImage}
                resizeMode="contain"
              />
              <View style={styles.viewerFooter}>
                <Text style={styles.viewerAngle}>{formatAngle(viewer.value)}</Text>
                <Text style={styles.viewerDate}>
                  {format(new Date(viewer.recordedAt), 'EEEE d MMMM yyyy', { locale: dateLocale })}
                </Text>
                <TouchableOpacity
                  style={styles.shareBtn}
                  onPress={() => confirmShare(viewer)}
                  disabled={sharing}
                  activeOpacity={0.85}
                >
                  <Ionicons name="people-outline" size={18} color={colors.textInverse} />
                  <Text style={styles.shareBtnText}>
                    {sharing ? t('common.loading') : t('progress.shareToCommunity')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => confirmDelete(viewer)}
                  disabled={deleting}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={t('progress.deletePhoto')}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.coral} />
                  <Text style={styles.deleteBtnText}>
                    {deleting ? t('common.loading') : t('progress.deletePhoto')}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    compareLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    compareLinkText: {
      ...typography.body,
      color: colors.text,
      flex: 1,
    },
    heroWrap: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      marginBottom: spacing.lg,
      backgroundColor: colors.surfaceMuted,
      ...shadows.md,
    },
    heroImage: {
      width: '100%',
      aspectRatio: 3 / 4,
    },
    heroOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: spacing.md,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    heroLabel: {
      ...typography.caption,
      color: 'rgba(255,255,255,0.85)',
      marginBottom: spacing.xs,
    },
    heroMeta: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
    },
    heroAngle: {
      ...typography.h2,
      color: '#FFFFFF',
      fontFamily: 'Satoshi-Bold',
    },
    heroDate: {
      ...typography.bodySmall,
      color: 'rgba(255,255,255,0.9)',
    },
    gallerySection: {
      marginBottom: spacing.lg,
    },
    galleryTitle: {
      ...typography.label,
      color: colors.textMuted,
      marginBottom: spacing.sm,
    },
    galleryRow: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    card: {
      width: CARD_WIDTH,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      ...shadows.sm,
    },
    cardImage: {
      width: '100%',
      aspectRatio: 3 / 4,
      backgroundColor: colors.surfaceMuted,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
    },
    cardAngle: {
      ...typography.label,
      color: colors.accentText,
      fontFamily: 'Satoshi-Bold',
    },
    cardDate: {
      ...typography.caption,
      color: colors.textMuted,
    },
    viewerRoot: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.95)',
    },
    viewerBackdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    viewerHeader: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      zIndex: 2,
    },
    viewerImage: {
      flex: 1,
      width: '100%',
    },
    shareBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      marginTop: spacing.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    shareBtnText: {
      ...typography.label,
      color: colors.textInverse,
    },
    // Discret et secondaire : la suppression ne doit jamais concurrencer le
    // partage dans le regard, seulement rester atteignable.
    deleteBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      marginTop: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    deleteBtnText: {
      ...typography.bodySmall,
      color: colors.coral,
    },
    viewerFooter: {
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    viewerAngle: {
      ...typography.h2,
      color: '#FFFFFF',
      fontFamily: 'Satoshi-Bold',
    },
    viewerDate: {
      ...typography.bodySmall,
      color: 'rgba(255,255,255,0.75)',
      marginTop: spacing.xs,
      textAlign: 'center',
    },
  });
}
