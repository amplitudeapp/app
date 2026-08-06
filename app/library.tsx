import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { SessionCard } from '../src/components/session/SessionCard';
import { Chip } from '../src/components/ui/Card';
import { useVideos } from '../src/hooks/useContent';
import { useTranslation } from '../src/context/LocaleContext';
import { EquipmentFilter, filterVideosByEquipment } from '../src/lib/programDisplay';
import { spacing, radius, typography} from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';

import { openSession } from '../src/navigation/sessionNavigation';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';

export default function LibraryScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { videos, loading } = useVideos();
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilter>('all');

  const filters: { key: EquipmentFilter; label: string }[] = [
    { key: 'all', label: t('library.filters.all') },
    { key: 'without', label: t('library.filters.withoutEquipment') },
    { key: 'with', label: t('library.filters.withEquipment') },
  ];

  const filteredVideos = useMemo(
    () => filterVideosByEquipment(videos, equipmentFilter),
    [videos, equipmentFilter]
  );

  const openVideo = (videoId: string) => {
    openSession(videoId, { returnTo: '/library' });
  };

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

      <ScreenHeader title={t('library.title')} large />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={styles.filtersContent}
      >
        {filters.map((filter) => (
          <Chip
            key={filter.key}
            label={filter.label}
            active={equipmentFilter === filter.key}
            onPress={() => setEquipmentFilter(filter.key)}
          />
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={colors.accentText} style={{ marginTop: spacing.xl }} />
      ) : filteredVideos.length === 0 ? (
        <Text style={styles.empty}>{t('library.empty')}</Text>
      ) : (
        filteredVideos.map((video) => (
          <SessionCard
            key={video.id}
            video={video}
            onPress={() => openVideo(video.id)}
          />
        ))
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
    filters: {
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    filtersContent: {
      gap: spacing.xs,
      paddingRight: spacing.lg,
    },
    empty: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: spacing.xl,
      textAlign: 'center',
    },
  });
}
