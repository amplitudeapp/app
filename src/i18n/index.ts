import { enUS, fr as frLocale } from 'date-fns/locale';
import type { Locale } from 'date-fns';
import type { ProgramProgressStats } from '../lib/programProgress';
import { WEEKLY_SESSION_GOAL } from '../lib/programProgress';
import { en } from './translations/en';
import { fr } from './translations/fr';

export type AppLocale = 'fr' | 'en';

export const translations = { fr, en } as const;

export type TranslationDictionary = typeof fr;

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : ''
  );
}

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

export function createTranslator(locale: AppLocale): TranslateFn {
  const dict = translations[locale] as Record<string, unknown>;
  return (key, vars) => {
    const value = getNestedValue(dict, key);
    if (typeof value === 'string') return interpolate(value, vars);
    return key;
  };
}

export function getDateLocale(locale: AppLocale): Locale {
  return locale === 'en' ? enUS : frLocale;
}

export function getWeekDayLabels(locale: AppLocale): readonly string[] {
  return translations[locale].weekDays;
}

export function getProgramFilters(locale: AppLocale): { key: string; label: string }[] {
  const filters = translations[locale].programs.filters;
  return [
    { key: 'all', label: filters.all },
    { key: 'split', label: filters.split },
    { key: 'pancake', label: filters.pancake },
    { key: 'backbend', label: filters.backbend },
    { key: 'mobility', label: filters.mobility },
  ];
}

export function getProgressPeriods(locale: AppLocale): { key: string; label: string }[] {
  const periods = translations[locale].progress.periods;
  return [
    { key: 'week', label: periods.week },
    { key: 'month', label: periods.month },
    { key: 'year', label: periods.year },
  ];
}

export function getSubscriptionFeatures(locale: AppLocale): readonly string[] {
  return translations[locale].subscription.features;
}

export function getPremiumPromptCopy(
  locale: AppLocale,
  reason: 'onboarding' | 'program' | 'session' | 'home' | 'community'
): { title: string; subtitle: string } {
  return translations[locale].subscription.prompts[reason];
}

export function getOnboardingSteps(locale: AppLocale) {
  const o = translations[locale].onboarding;
  return [
    { title: o.step1Title, description: o.step1Desc },
    { title: o.step2Title, description: o.step2Desc },
    { title: o.step3Title, description: o.step3Desc },
  ];
}

export function formatProgressSubtitle(stats: ProgramProgressStats, t: TranslateFn): string {
  const programPct = Math.round(stats.programProgress * 100);
  const weekLine = t('home.progressWeek', { week: stats.currentWeek });

  if (stats.totalVideos === 0) {
    return `${weekLine} · ${t('home.progressWeekSessions', {
      count: stats.sessionsThisWeek,
      goal: WEEKLY_SESSION_GOAL,
    })}`;
  }

  if (stats.completedVideos >= stats.totalVideos) {
    return `${weekLine} · ${t('home.progressComplete', {
      count: stats.sessionsThisWeek,
      goal: WEEKLY_SESSION_GOAL,
    })}`;
  }

  return `${weekLine} · ${t('home.progressProgram', {
    completed: stats.completedVideos,
    total: stats.totalVideos,
    pct: programPct,
  })}`;
}
