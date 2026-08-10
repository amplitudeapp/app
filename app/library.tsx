import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { SessionCard } from '../src/components/session/SessionCard';
import { Chip } from '../src/components/ui/Card';
import { useMethods, usePrograms, useVideos } from '../src/hooks/useContent';
import { useTranslation } from '../src/context/LocaleContext';
import {
  EquipmentFilter,
  filterVideosByEquipment,
  filterVideosByLevel,
  getVideoLevelFilters,
  groupVideosByMethod,
  VideoLevelFilter,
} from '../src/lib/programDisplay';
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
  const { methods } = useMethods();
  const { programs } = usePrograms();
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilter>('all');
  const [levelFilter, setLevelFilter] = useState<VideoLevelFilter>('all');

  const equipmentFilters: { key: EquipmentFilter; label: string }[] = [
    { key: 'all', label: t('library.filters.all') },
    { key: 'without', label: t('library.filters.withoutEquipment') },
    { key: 'with', label: t('library.filters.withEquipment') },
  ];

  const levelFilters = useMemo(
    () => getVideoLevelFilters(videos, t('library.filters.all'), (level) => t(`library.levels.${level}`)),
    [videos, t]
  );

  const filteredVideos = useMemo(
    () => filterVideosByLevel(filterVideosByEquipment(videos, equipmentFilter), levelFilter),
    [videos, equipmentFilter, levelFilter]
  );

  const groups = useMemo(
    () => groupVideosByMethod(filteredVideos, programs, methods),
    [filteredVideos, programs, methods]
  );

  // Au-delà de deux rubriques l'écran devient un mur : on ne déplie que la
  // première, les autres restent à portée d'un geste.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const isExpanded = (methodId: string) => {
    const stored = collapsed[methodId];
    if (stored !== undefined) return !stored;
    return groups.length <= 2 || groups[0]?.method.id === methodId;
  };
  const toggleGroup = (methodId: string) =>
    setCollapsed((prev) => ({ ...prev, [methodId]: isExpanded(methodId) }));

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

      {levelFilters.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
        >
          {levelFilters.map((filter) => (
            <Chip
              key={filter.key}
              label={filter.label}
              active={levelFilter === filter.key}
              onPress={() => setLevelFilter(filter.key)}
            />
          ))}
        </ScrollView>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={styles.filtersContent}
      >
        {equipmentFilters.map((filter) => (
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
      ) : groups.length === 0 ? (
        <Text style={styles.empty}>{t('library.empty')}</Text>
      ) : (
        groups.map((group) => {
          const expanded = isExpanded(group.method.id);
          return (
            <View key={group.method.id} style={styles.group}>
              <TouchableOpacity
                style={styles.groupHeader}
                onPress={() => toggleGroup(group.method.id)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={group.method.title}
              >
                <View style={styles.groupHeaderText}>
                  <Text style={styles.groupTitle}>{group.method.title}</Text>
                  <Text style={styles.groupCount}>
                    {t('library.courseCount', { count: group.videos.length })}
                  </Text>
                </View>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.textMuted}
                />
              </TouchableOpacity>

              {expanded ? (
                <>
                  {/* La consigne d'entrée de la rubrique : matériel nécessaire,
                      combien de temps répéter un cours. C'est ce qui se perdait
                      quand le filtre menait droit aux cours. */}
                  {group.method.description?.trim() ? (
                    <Text style={styles.groupDescription}>{group.method.description}</Text>
                  ) : null}
                  {group.videos.map((video) => (
                    <SessionCard
                      key={video.id}
                      video={video}
                      onPress={() => openVideo(video.id)}
                    />
                  ))}
                </>
              ) : null}
            </View>
          );
        })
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
    group: { marginBottom: spacing.lg },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
    },
    groupHeaderText: { flex: 1 },
    groupTitle: { ...typography.h3, color: colors.text },
    groupCount: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginTop: 2,
    },
    groupDescription: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      lineHeight: 20,
      marginBottom: spacing.md,
    },
  });
}
