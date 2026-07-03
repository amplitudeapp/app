import { getSupabase } from '../../lib/supabase';
import { assertSupabaseConfigured } from '../../lib/config';
import { getDeviceId, getDeviceLabel } from '../../lib/deviceId';

export class SessionRevokedError extends Error {
  constructor() {
    super('SESSION_REVOKED');
    this.name = 'SessionRevokedError';
  }
}

export function isSessionRevokedError(error: unknown): boolean {
  return error instanceof SessionRevokedError || (error as Error)?.message === 'SESSION_REVOKED';
}

function isMissingDeviceColumnError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: string; message?: string };
  return (
    candidate.code === '42703' ||
    candidate.code === 'PGRST204' ||
    (candidate.message?.includes('active_device_id') ?? false)
  );
}

/** Enregistre cet appareil comme session active (sans edge function). */
export async function claimDeviceSession(): Promise<void> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;

  const { data: sessionData } = await sb.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) throw new Error('Not authenticated');

  const deviceId = await getDeviceId();
  const deviceName = getDeviceLabel();

  const { error } = await sb
    .from('profiles')
    .update({
      active_device_id: deviceId,
      active_device_at: new Date().toISOString(),
      active_device_name: deviceName,
    })
    .eq('id', userId);

  if (!error) return;

  if (isMissingDeviceColumnError(error)) {
    if (__DEV__) console.warn('[deviceSession] active_device columns missing, skipping');
    return;
  }

  throw error;
}

export async function ensureDeviceSession(userId: string): Promise<void> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;
  const localDeviceId = await getDeviceId();

  const { data, error } = await sb
    .from('profiles')
    .select('active_device_id')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingDeviceColumnError(error)) return;
    throw error;
  }

  if (!data?.active_device_id) {
    await claimDeviceSession();
    return;
  }

  if (data.active_device_id !== localDeviceId) {
    await sb.auth.signOut();
    throw new SessionRevokedError();
  }
}
