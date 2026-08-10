const BUCKET = 'progress-photos';

/**
 * Storage path to delete for a measurement photo, or null when there is nothing
 * of ours to remove.
 *
 * `photo_url` holds different shapes depending on when the row was written: a
 * storage path for current uploads, a full public URL for legacy rows, and
 * occasionally a local `file://` URI that never reached the server. Deleting
 * must never guess: anything we cannot confidently resolve inside our own
 * bucket is left alone.
 */
export function resolveDeletableStoragePath(stored: string | undefined | null): string | null {
  const value = stored?.trim();
  if (!value) return null;

  if (value.startsWith('file://')) return null;

  if (value.startsWith('http://') || value.startsWith('https://')) {
    const marker = `/${BUCKET}/`;
    const index = value.indexOf(marker);
    if (index === -1) return null;

    const path = value.slice(index + marker.length).split('?')[0];
    return path || null;
  }

  return value;
}
