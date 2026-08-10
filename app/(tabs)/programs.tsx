import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsive, SIDEBAR_WIDTH } from '../../src/hooks/useResponsive';
import { ProgramCard } from '../../src/components/program/ProgramCard';
import { ActiveProgramSummaryCard } from '../../src/components/home/ActiveProgramCard';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { TabBar } from '../../src/components/ui/TabBar';
import { Chip } from '../../src/components/ui/Card';
import { useMethods, usePrograms, useVideos } from '../../src/hooks/useContent';
import { useHomeSessionCache } from '../../src/hooks/useHomeSessionCache';
import { methodToCardProgram } from '../../src/lib/mappers';
import {
  getMethodIdsByLevel,
  getMethodLevelFiltersFromCourses,
} from '../../src/lib/programDisplay';
import type { VideoLevel } from '../../src/types';
import { resolveActiveProgramIds } from '../../src/lib/activePrograms';
import { useAuth } from '../../src/context/AuthContext';
import { openMethod as navigateToMethod } from '../../src/navigation/methodNavigation';
import { spacing, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
type ProgramsScreenTab = 'all' | 'inProgress';

export default function ProgramsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isTablet, isLandscape, screenWidth } = useResponsive();
  const gridColumns = isTablet ? (isLandscape ? 3 : 2) : 1;
  const gridGap = spacing.md;
  const availableWidth =
    screenWidth - (isTablet ? SIDEBAR_WIDTH : 0) - spacing.lg * 2;
  const cardWidth =
    gridColumns > 1
      ? (availableWidth - gridGap * (gridColumns - 1)) / gridColumns
      : undefined;
  const router = useRouter();
  const { t } = useTranslation();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [screenTab, setScreenTab] = useState<ProgramsScreenTab>('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const { user } = useAuth();
  const { methods, loading: methodsLoading } = useMethods();
  const { programs } = usePrograms();
  const { videos } = useVideos();
  const { sessionLogs } = useHomeSessionCache();
  const activeProgramIds = useMemo(() => resolveActiveProgramIds(user), [user]);

  useEffect(() => {
    if (tab === 'inProgress') {
      setScreenTab('inProgress');
    }
  }, [tab]);

  // Les niveaux viennent des cours, pas du sous-titre de la rubrique : c'est
  // le seul endroit où « Grands débutants » existe réellement.
  const methodIdsByLevel = useMemo(
    () => getMethodIdsByLevel(videos, programs, methods),
    [videos, programs, methods]
  );

  const filters = useMemo(
    () =>
      getMethodLevelFiltersFromCourses(
        methodIdsByLevel,
        t('programs.filters.all'),
        (level) => t(`library.levels.${level}`)
      ),
    [methodIdsByLevel, t]
  );

  const filteredMethods = useMemo(() => {
    if (activeFilter === 'all') return methods;
    const allowed = methodIdsByLevel.get(activeFilter as VideoLevel);
    return allowed ? methods.filter((method) => allowed.has(method.id)) : [];
  }, [methods, activeFilter, methodIdsByLevel]);

  const openMethod = (methodId: string) => {
    void navigateToMethod(methodId);
  };

  const screenTabs = useMemo(
    () => [
      { key: 'all' as const, label: t('programs.tabs.all') },
      { key: 'inProgress' as const, label: t('programs.tabs.inProgress') },
    ],
    [t]
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: isTablet ? spacing.xl : insets.bottom + 120,
        paddingHorizontal: spacing.lg,
      }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={t('programs.title')} large />

      {/* The full catalogue is the only place with enough courses for the
          with/without equipment filter to be useful. */}
      <TouchableOpacity
        style={styles.libraryLink}
        onPress={() => router.push('/library')}
        activeOpacity={0.8}
      >
        <Ionicons name="albums-outline" size={18} color={colors.accentText} />
        <Text style={styles.libraryLinkText}>{t('library.open')}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </TouchableOpacity>

      <TabBar tabs={screenTabs} active={screenTab} onChange={setScreenTab} />

      {screenTab === 'inProgress' ? (
        activeProgramIds.length === 0 ? (
          <Text style={styles.empty}>{t('programs.emptyInProgress')}</Text>
        ) : (
          activeProgramIds.map((programId) => (
            <ActiveProgramSummaryCard
              key={programId}
              programId={programId}
              methods={methods}
              sessionLogs={sessionLogs}
              onPress={() => router.push(`/program/${programId}`)}
            />
          ))
        )
      ) : (
        <>
          {filters.length > 1 ? (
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
                  active={activeFilter === filter.key}
                  onPress={() => setActiveFilter(filter.key)}
                />
              ))}
            </ScrollView>
          ) : null}

          {methodsLoading && filteredMethods.length === 0 ? (
            <Text style={styles.empty}>{t('common.loading')}</Text>
          ) : filteredMethods.length === 0 ? (
            <Text style={styles.empty}>{t('programs.emptyAll')}</Text>
          ) : (
            <View style={gridColumns > 1 ? [styles.grid, { columnGap: gridGap }] : undefined}>
              {filteredMethods.map((method) => (
                <ProgramCard
                  key={method.id}
                  program={methodToCardProgram(method)}
                  hideDuration
                  showDescription
                  onPress={() => openMethod(method.id)}
                  style={cardWidth ? { width: cardWidth } : undefined}
                />
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    filters: { marginBottom: spacing.lg },
    filtersContent: { gap: spacing.sm, paddingVertical: spacing.xs },
    empty: {
      ...typography.body,
      color: colors.textSecondary,
      marginTop: spacing.md,
    },
    libraryLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    libraryLinkText: {
      ...typography.body,
      color: colors.text,
      flex: 1,
    },
  });
}
