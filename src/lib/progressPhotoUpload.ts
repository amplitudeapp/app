import { getSupabase } from './supabase';
import { assertSupabaseConfigured } from './config';
import type { ProgressMeasurement } from '../types';

const BUCKET = 'progress-photos';
const SIGNED_URL_TTL_SEC = 60 * 60;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function uploadProgressPhoto(userId: string, localUri: string): Promise<string> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;
  const path = `${userId}/${Date.now()}.jpg`;

  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error('Impossible de lire la photo.');
  }

  const buffer = await response.arrayBuffer();

  const { error } = await sb.storage.from(BUCKET).upload(path, buffer, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/** Chemin storage ou URL déjà publique → URL affichable */
export async function resolveProgressPhotoUrl(stored: string | undefined): Promise<string | null> {
  if (!stored) return null;
  if (
    stored.startsWith('http://') ||
    stored.startsWith('https://') ||
    stored.startsWith('file://')
  ) {
    return stored;
  }

  assertSupabaseConfigured();
  const sb = getSupabase()!;

  const cached = signedUrlCache.get(stored);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const { data, error } = await sb.storage
    .from(BUCKET)
    .createSignedUrl(stored, SIGNED_URL_TTL_SEC);

  if (error || !data?.signedUrl) return null;

  signedUrlCache.set(stored, {
    url: data.signedUrl,
    expiresAt: Date.now() + (SIGNED_URL_TTL_SEC - 5 * 60) * 1000,
  });

  return data.signedUrl;
}

export async function resolveProgressPhotoUrls(
  measurements: ProgressMeasurement[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  await Promise.all(
    measurements.map(async (m) => {
      if (!m.photoUrl) return;
      const url = await resolveProgressPhotoUrl(m.photoUrl);
      if (url) map.set(m.id, url);
    })
  );
  return map;
}
