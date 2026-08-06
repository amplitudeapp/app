import { getSupabase } from './supabase';
import { assertSupabaseConfigured } from './config';

const PRIVATE_BUCKET = 'progress-photos';
const PUBLIC_BUCKET = 'community-photos';

/**
 * Copies one progress photo into the public community bucket and returns its
 * public URL.
 *
 * The original stays in the private bucket: sharing must never make the whole
 * measurement history readable, only the single photo the member picked. Call
 * this once the member has explicitly confirmed the share.
 */
export async function shareProgressPhotoToCommunity(
  userId: string,
  storagePath: string
): Promise<string> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;

  const destination = `${userId}/${Date.now()}.jpg`;

  const { error } = await sb.storage
    .from(PRIVATE_BUCKET)
    .copy(storagePath, destination, { destinationBucket: PUBLIC_BUCKET });
  if (error) throw error;

  const { data } = sb.storage.from(PUBLIC_BUCKET).getPublicUrl(destination);
  return data.publicUrl;
}

/**
 * Removes a shared copy. Must run whenever the post is deleted — the public URL
 * stays reachable otherwise, even though the post is gone.
 */
export async function removeSharedCommunityPhoto(publicUrl: string): Promise<void> {
  assertSupabaseConfigured();
  const sb = getSupabase()!;

  const path = extractCommunityPhotoPath(publicUrl);
  if (!path) return;

  const { error } = await sb.storage.from(PUBLIC_BUCKET).remove([path]);
  if (error) throw error;
}

/** `.../community-photos/<uid>/<file>.jpg` → `<uid>/<file>.jpg` */
export function extractCommunityPhotoPath(publicUrl: string): string | null {
  const marker = `/${PUBLIC_BUCKET}/`;
  const index = publicUrl.indexOf(marker);
  if (index === -1) return null;

  const path = publicUrl.slice(index + marker.length).split('?')[0];
  return path || null;
}
