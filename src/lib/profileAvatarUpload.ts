import { getSupabase } from './supabase';
import { assertSupabaseConfigured } from './config';

const BUCKET = 'avatars';

export async function uploadProfileAvatar(userId: string, localUri: string): Promise<string> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;

  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error('Impossible de lire la photo.');
  }

  const buffer = await response.arrayBuffer();
  const path = `${userId}/avatar.jpg`;

  const { error } = await sb.storage.from(BUCKET).upload(path, buffer, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;

  const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}
