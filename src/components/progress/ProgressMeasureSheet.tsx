import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Dimensions,
  ScrollView,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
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
import {
  getLocalizedProgressExercises,
  getLocalizedAnglePreset,
  type ProgressExercise,
} from '../../lib/angleMeasure';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type Props = {
  visible: boolean;
  onClose: () => void;
  onPhotoReady: (presetKey: string, imageUri: string) => void;
};

export function ProgressMeasureSheet({ visible, onClose, onPhotoReady }: Props) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [selected, setSelected] = useState<ProgressExercise | null>(null);
  const progressExercises = useMemo(() => getLocalizedProgressExercises(t), [t]);

  useEffect(() => {
    if (visible) {
      setSelected(null);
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
    if (!selected) return;

    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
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
    onPhotoReady(selected.presetKey, result.assets[0].uri);
  }

  const preset = selected ? getLocalizedAnglePreset(selected.presetKey, t) : null;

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

          <Text style={styles.sectionLabel}>{t('progress.measureSheet.exercise')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.exerciseRow}
          >
            {progressExercises.map((exercise) => (
              <Chip
                key={exercise.presetKey}
                label={exercise.label}
                active={selected?.presetKey === exercise.presetKey}
                onPress={() => setSelected(exercise)}
              />
            ))}
          </ScrollView>

          {preset ? (
            <View style={styles.guideBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.accent} />
              <Text style={styles.guideText}>{preset.guide}</Text>
            </View>
          ) : null}

          <Button
            title={t('progress.measureSheet.takePhoto')}
            onPress={() => pickImage('camera')}
            disabled={!selected}
            fullWidth
            style={styles.cta}
          />
          <Button
            title={t('progress.measureSheet.importGallery')}
            variant="secondary"
            onPress={() => pickImage('library')}
            disabled={!selected}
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
    exerciseRow: {
      gap: spacing.md,
      paddingVertical: spacing.xs,
      paddingBottom: spacing.md,
    },
    guideBox: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'flex-start',
      backgroundColor: colors.accentSubtle,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.lg,
    },
    guideText: {
      flex: 1,
      ...typography.bodySmall,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    cta: { marginBottom: spacing.sm },
  });
}
