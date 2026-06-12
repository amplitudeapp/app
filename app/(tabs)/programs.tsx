import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgramCard } from '../../src/components/program/ProgramCard';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Chip } from '../../src/components/ui/Card';
import { usePrograms } from '../../src/hooks/useContent';
import { useAuth } from '../../src/context/AuthContext';
import { useSubscription } from '../../src/context/SubscriptionContext';
import { isProgramLocked } from '../../src/lib/contentAccess';
import { spacing } from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTranslation } from '../../src/context/LocaleContext';
import { getProgramFilters } from '../../src/i18n';

export default function ProgramsScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { locale, t } = useTranslation();
  const filters = useMemo(() => getProgramFilters(locale), [locale]);
  const [activeFilter, setActiveFilter] = useState('all');

  const { isPremium } = useAuth();
  const { requirePremium } = useSubscription();
  const { programs } = usePrograms();

  const openProgram = (programId: string) => {
    const program = programs.find((p) => p.id === programId);
    if (program && isProgramLocked(program, isPremium) && !requirePremium('program')) {
      return;
    }
    router.push(`/program/${programId}`);
  };

  const activeLabel = filters.find((f) => f.key === activeFilter)?.label ?? '';
  const filtered =
    activeFilter === 'all'
      ? programs
      : programs.filter(
          (p) =>
            p.title.includes(activeLabel) ||
            (activeFilter === 'mobility' && p.goal === 'hip-mobility')
        );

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
      <ScreenHeader title={t('programs.title')} large />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={styles.filtersContent}
      >
        {filters.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            active={activeFilter === f.key}
            onPress={() => setActiveFilter(f.key)}
          />
        ))}
      </ScrollView>

      {filtered.map((program) => (
        <ProgramCard
          key={program.id}
          program={program}
          locked={isProgramLocked(program, isPremium)}
          onPress={() => openProgram(program.id)}
        />
      ))}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    filters: { marginBottom: spacing.lg },
    filtersContent: { gap: spacing.sm, paddingVertical: spacing.xs },
  });
}
