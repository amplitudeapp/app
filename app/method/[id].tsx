import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ProgramCard } from '../../src/components/program/ProgramCard';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { useMethod, useMethods, useProgramsByMethod } from '../../src/hooks/useContent';
import { useResponsive, SIDEBAR_WIDTH } from '../../src/hooks/useResponsive';
import { spacing, typography } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';

export default function MethodProgramsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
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
  const { methods } = useMethods();
  const methodFromList = useMemo(
    () => methods.find((item) => item.id === id),
    [methods, id]
  );
  const { method, loading: methodLoading } = useMethod(id ?? '');
  const { programs, loading: programsLoading } = useProgramsByMethod(id ?? '');
  const displayMethod = method ?? methodFromList;
  const blockingLoad = !displayMethod && methodLoading && programs.length === 0;

  const pageDescription = useMemo(() => {
    const methodText = displayMethod?.description?.trim();
    if (methodText) return methodText;
    if (programs.length === 1) {
      return programs[0].description?.trim() ?? '';
    }
    return '';
  }, [displayMethod?.description, programs]);

  const openProgram = (programId: string) => {
    router.push(`/program/${programId}`);
  };

  if (blockingLoad) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.accentText} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + 120,
        paddingHorizontal: spacing.lg,
      }}
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity
        onPress={() => router.back()}
        style={styles.back}
        accessibilityRole="button"
        accessibilityLabel={t('tabs.programs')}
      >
        <Ionicons name="chevron-back" size={18} color={colors.text} style={styles.backIcon} />
        <Text style={styles.backLabel}>{t('tabs.programs')}</Text>
      </TouchableOpacity>

      <ScreenHeader title={displayMethod?.title ?? t('programs.methodProgramsTitle')} />

      {pageDescription ? (
        <Text style={styles.description}>{pageDescription}</Text>
      ) : null}

      {programsLoading && programs.length === 0 ? (
        <View style={styles.inlineLoading}>
          <ActivityIndicator size="small" color={colors.accentText} />
        </View>
      ) : programs.length === 0 ? (
        <Text style={styles.empty}>{t('programs.emptyMethodPrograms')}</Text>
      ) : (
        <View style={gridColumns > 1 ? [styles.grid, { columnGap: gridGap }] : undefined}>
          {programs.map((program) => (
            <ProgramCard
              key={program.id}
              program={program}
              showDescription={programs.length > 1}
              onPress={() => openProgram(program.id)}
              style={cardWidth ? { width: cardWidth } : undefined}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    loadingScreen: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    inlineLoading: {
      alignItems: 'center',
      paddingVertical: spacing.xxl,
    },
    back: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      marginBottom: spacing.sm,
      marginLeft: -spacing.xs,
      paddingVertical: spacing.xs,
      paddingRight: spacing.md,
    },
    backIcon: {
      marginTop: 1,
    },
    backLabel: {
      ...typography.label,
      color: colors.text,
      fontSize: 16,
      lineHeight: 20,
    },
    empty: { color: colors.textSecondary, marginTop: spacing.md },
    description: {
      ...typography.body,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
      lineHeight: 24,
    },
  });
}
