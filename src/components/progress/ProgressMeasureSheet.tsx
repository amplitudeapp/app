import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Card';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';
import { getLocalizedProgressExercises } from '../../lib/angleMeasure';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type Props = {
  visible: boolean;
  onClose: () => void;
  /** presetKey = the measured posture (split / pancake / backbend / hip) */
  onPhotoReady: (presetKey: string, imageUri: string) => void;
};

export function ProgressMeasureSheet({ visible, onClose, onPhotoReady }: Props) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  // The user picks WHICH posture to measure, so the goniometer layout matches
  // (fixes the "always Grand Écart" bug — postures are no longer inferred from
  // the content method's free-text goal).
  const postures = useMemo(() => getLocalizedProgressExercises(t), [t]);
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('split');

  useEffect(() => {
    if (visible) {
      setSelectedPresetKey('split');
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 22,
          stiffness: 220,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, translateY, backdropOpacity]);

  async function pickImage(source: 'camera' | 'library') {
    if (!selectedPresetKey) return;

    // Sur Android, choisir une photo passe par le sélecteur système, qui ne
    // demande aucune permission — et Google Play refuse les apps qui réclament
    // READ_MEDIA_IMAGES quand ce sélecteur suffit. La caméra, elle, en a
    // toujours besoin.
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : Platform.OS === 'android'
          ? { granted: true }
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert(
        t('progress.measureSheet.permissionTitle'),
        t('progress.measureSheet.permissionBody')
      );
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.85,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.85,
          });

    if (result.canceled || !result.assets[0]?.uri) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPhotoReady(selectedPresetKey, result.assets[0].uri);
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: insets.bottom + spacing.lg,
              maxHeight: SCREEN_HEIGHT * 0.88,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>{t('progress.measureSheet.title')}</Text>
          <Text style={styles.subtitle}>{t('progress.measureSheet.subtitle')}</Text>

          <Text style={styles.sectionLabel}>{t('progress.measureSheet.posture')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.methodRow}
          >
            {postures.map((posture) => (
              <Chip
                key={posture.presetKey}
                label={posture.label}
                active={selectedPresetKey === posture.presetKey}
                onPress={() => setSelectedPresetKey(posture.presetKey)}
              />
            ))}
          </ScrollView>

          <Button
            title={t('progress.measureSheet.takePhoto')}
            onPress={() => pickImage('camera')}
            disabled={!selectedPresetKey}
            fullWidth
            style={styles.cta}
          />
          <Button
            title={t('progress.measureSheet.importGallery')}
            variant="secondary"
            onPress={() => pickImage('library')}
            disabled={!selectedPresetKey}
            fullWidth
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.surfaceElevated,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      ...shadows.lg,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
      marginBottom: spacing.md,
    },
    title: {
      ...typography.h2,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    sectionLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: spacing.sm,
    },
    methodRow: {
      gap: spacing.md,
      paddingVertical: spacing.xs,
      paddingBottom: spacing.lg,
    },
    cta: { marginBottom: spacing.sm },
  });
}
