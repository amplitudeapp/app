import { describe, expect, it } from 'vitest';
import { resolveDeletableStoragePath } from './progressPhotoDelete';

/**
 * A measurement can hold three kinds of value in photo_url, depending on when
 * it was created: a storage path (current), a public URL (legacy rows), or a
 * local file:// URI that never reached the server. Only the first two point at
 * something we own and may delete.
 */
describe('resolveDeletableStoragePath', () => {
  it('returns a storage path as-is', () => {
    expect(resolveDeletableStoragePath('user-1/1781442748776.jpg')).toBe(
      'user-1/1781442748776.jpg'
    );
  });

  it('extracts the path from a legacy public URL', () => {
    expect(
      resolveDeletableStoragePath(
        'https://wiauetxhzdfjurlpiwkv.supabase.co/storage/v1/object/public/progress-photos/user-1/photo.jpg'
      )
    ).toBe('user-1/photo.jpg');
  });

  it('strips the query string of a signed URL', () => {
    expect(
      resolveDeletableStoragePath(
        'https://x.supabase.co/storage/v1/object/sign/progress-photos/user-1/photo.jpg?token=abc'
      )
    ).toBe('user-1/photo.jpg');
  });

  it('ignores a local file that was never uploaded', () => {
    expect(resolveDeletableStoragePath('file:///var/mobile/tmp/photo.jpg')).toBeNull();
  });

  it('ignores a URL pointing at another bucket', () => {
    expect(
      resolveDeletableStoragePath(
        'https://x.supabase.co/storage/v1/object/public/community-photos/user-1/photo.jpg'
      )
    ).toBeNull();
  });

  it('ignores an empty value', () => {
    expect(resolveDeletableStoragePath(undefined)).toBeNull();
    expect(resolveDeletableStoragePath('')).toBeNull();
    expect(resolveDeletableStoragePath('   ')).toBeNull();
  });
});
