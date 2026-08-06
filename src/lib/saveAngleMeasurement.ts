import { getSupabase } from './supabase';
import { assertSupabaseConfigured } from './config';
import { supabaseAuth } from '../services/supabase/auth';
import { userDataService } from '../services/supabase/userData';
import { uploadProgressPhoto } from './progressPhotoUpload';
import { getAnglePreset, type Point2 } from './angleMeasure';
import type { ProgressMeasurement } from '../types';

async function ensureAuthenticatedSession(userId: string) {
  assertSupabaseConfigured();
  const sb = getSupabase()!;
  const { data, error } = await sb.auth.refreshSession();
  if (error) throw error;

  const session = data.session;
  if (!session?.user?.id) {
    throw new Error('Session expirée. Reconnectez-vous.');
  }
  if (session.user.id !== userId) {
    throw new Error('Session invalide. Reconnectez-vous.');
  }
  return session;
}

function isForeignKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23503'
  );
}

export async function saveAngleMeasurement(
  userId: string,
  presetKey: string,
  imageUri: string,
  angle: number,
  methodId: string,
  /** Handle positions, kept so the angle can be redrawn on the photo later. */
  points?: [Point2, Point2, Point2] | null
): Promise<ProgressMeasurement> {
  const preset = getAnglePreset(presetKey);
  const session = await ensureAuthenticatedSession(userId);

  let photoUrl: string;
  try {
    photoUrl = await uploadProgressPhoto(userId, imageUri);
  } catch (error) {
    if (__DEV__) console.error('[saveAngleMeasurement] photo upload failed', error);
    throw error;
  }

  const payload = {
    methodId,
    type: preset.measurementType,
    label: preset.label,
    value: Math.round(angle * 10) / 10,
    unit: 'deg' as const,
    recordedAt: new Date().toISOString(),
    photoUrl,
    ...(points ? { points } : {}),
  };

  try {
    return await userDataService.addMeasurement(userId, payload);
  } catch (error) {
    if (!isForeignKeyError(error)) throw error;

    await supabaseAuth.ensureProfile(userId, session.user.email ?? '', {
      firstName: session.user.user_metadata?.first_name,
      lastName: session.user.user_metadata?.last_name,
    });
    return userDataService.addMeasurement(userId, payload);
  }
}
