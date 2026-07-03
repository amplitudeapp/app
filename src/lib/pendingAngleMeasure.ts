import type { ProgressMeasurement } from '../types';

/** Passage photo → écran mesure (évite 2 Modals empilées) */
let pending: { presetKey: string; imageUri: string; methodId: string } | null = null;

/** Retour Progrès après enregistrement réussi */
let pendingView: { tab: 'stats'; methodId: string } | null = null;

export function setPendingAngleMeasure(presetKey: string, imageUri: string, methodId: string) {
  pending = { presetKey, imageUri, methodId };
}

export function consumePendingAngleMeasure() {
  const value = pending;
  pending = null;
  return value;
}

export function clearPendingAngleMeasure() {
  pending = null;
}

export function setPendingProgressView(methodId: string) {
  pendingView = { tab: 'stats', methodId };
}

export function consumePendingProgressView() {
  const value = pendingView;
  pendingView = null;
  return value;
}

type PostgrestLikeError = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

function asPostgrestError(error: unknown): PostgrestLikeError | null {
  if (typeof error !== 'object' || error === null) return null;
  const candidate = error as PostgrestLikeError;
  if (typeof candidate.message !== 'string' || candidate.message.length === 0) return null;
  return candidate;
}

type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

export function formatAppError(error: unknown, t: TranslateFn): string {
  const pg = asPostgrestError(error);
  if (pg) {
    if (pg.code === '42501') return t('errors.accessDenied');
    if (pg.code === '23503') return t('errors.incompleteProfile');
    if (pg.code === 'PGRST116') return t('errors.noDataSaved');
    const parts = [pg.message, pg.details, pg.hint].filter(
      (part): part is string => typeof part === 'string' && part.length > 0
    );
    if (parts.length > 0) return parts.join('\n');
  }

  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.length > 0) return error;
  return t('errors.saveFailed');
}
