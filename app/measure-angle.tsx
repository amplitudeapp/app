import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { AngleMeasureEditor } from '../src/components/progress/AngleMeasureEditor';
import { Button } from '../src/components/ui/Button';
import { getLocalizedAnglePreset, formatAngle, type Point2 } from '../src/lib/angleMeasure';
import { saveAngleMeasurement } from '../src/lib/saveAngleMeasurement';
import {
  clearPendingAngleMeasure,
  consumePendingAngleMeasure,
  formatAppError,
  setPendingProgressView,
} from '../src/lib/pendingAngleMeasure';
import { useAuth } from '../src/context/AuthContext';
import { spacing, typography } from '../src/theme';
import { AppColors } from '../src/theme/colors';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';

export default function MeasureAngleScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ preset?: string }>();
  const presetKey = typeof params.preset === 'string' ? params.preset : 'split';
  const preset = useMemo(() => getLocalizedAnglePreset(presetKey, t), [presetKey, t]);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [methodId, setMethodId] = useState<string | null>(null);
  const [angle, setAngle] = useState(0);
  // Stored with the measurement so the angle can be redrawn on the photo later
  // (before/after comparison).
  const [points, setPoints] = useState<[Point2, Point2, Point2] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const pending = consumePendingAngleMeasure();
    if (pending?.imageUri && pending.methodId) {
      setImageUri(pending.imageUri);
      setMethodId(pending.methodId);
      return;
    }
    Alert.alert(t('progress.measureAngle.photoMissing'), t('progress.measureAngle.photoMissingBody'), [
      { text: 'OK', onPress: () => router.back() },
    ]);
  }, [router, t]);

  useEffect(() => {
    return () => clearPendingAngleMeasure();
  }, []);

  async function handleSave() {
    if (!user || !imageUri || !methodId) return;
    if (angle < 5) {
      Alert.alert(
        t('progress.measureAngle.badPoints'),
        t('progress.measureAngle.badPointsBody')
      );
      return;
    }

    setSaving(true);
    try {
      await saveAngleMeasurement(user.id, presetKey, imageUri, angle, methodId, points);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPendingProgressView(methodId);
      router.back();
    } catch (e) {
      if (__DEV__) console.error('[measure-angle] save failed', e);
      Alert.alert(t('common.error'), formatAppError(e, t));
    } finally {
      setSaving(false);
    }
  }

  if (!imageUri) {
    return <View style={styles.container} />;
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <View style={[styles.inner, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.closeBtn}
            hitSlop={12}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>{preset.label}</Text>
            <Text style={styles.headerSub}>{t('progress.measureAngle.placePoints')}</Text>
          </View>
          <View style={styles.closeBtn} />
        </View>

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: insets.bottom + spacing.xl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.hint}>{preset.pointLabels.join(' → ')}</Text>
          <AngleMeasureEditor
            key={imageUri}
            imageUri={imageUri}
            preset={preset}
            onAngleChange={setAngle}
            onPointsChange={setPoints}
          />
          <View style={styles.actions}>
            <Button title={t('progress.measureAngle.save')} onPress={handleSave} loading={saving} fullWidth />
          </View>
          <Text style={styles.savedHint}>
            {t('progress.measureAngle.savedHint', {
              angle: formatAngle(angle),
              label: preset.label,
            })}
          </Text>
        </ScrollView>
      </View>
    </GestureHandlerRootView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    inner: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerText: { flex: 1, alignItems: 'center' },
    headerTitle: { ...typography.h3, color: colors.text },
    headerSub: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2 },
    hint: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.md,
    },
    actions: { marginTop: spacing.lg },
    savedHint: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.md,
    },
  });
}
