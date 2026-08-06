import { describe, expect, it, vi } from 'vitest';

// The module reaches Supabase, which pulls the React Native runtime. The path
// helper below is pure, so the native edges are stubbed away.
vi.mock('./supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('./config', () => ({ assertSupabaseConfigured: vi.fn() }));

import { extractCommunityPhotoPath } from './communityPhotoShare';

/**
 * Deleting the shared copy relies on recovering its storage path from the
 * public URL — if that fails silently the photo stays readable forever after
 * the post is gone.
 */
describe('extractCommunityPhotoPath', () => {
  it('recovers the storage path from a public URL', () => {
    expect(
      extractCommunityPhotoPath(
        'https://xyz.supabase.co/storage/v1/object/public/community-photos/user-1/1754400000000.jpg'
      )
    ).toBe('user-1/1754400000000.jpg');
  });

  it('drops any query string', () => {
    expect(
      extractCommunityPhotoPath(
        'https://xyz.supabase.co/storage/v1/object/public/community-photos/user-1/a.jpg?token=abc'
      )
    ).toBe('user-1/a.jpg');
  });

  it('returns nothing for a URL from another bucket', () => {
    expect(
      extractCommunityPhotoPath(
        'https://xyz.supabase.co/storage/v1/object/public/avatars/user-1/a.jpg'
      )
    ).toBeNull();
  });

  it('returns nothing when the path is missing', () => {
    expect(extractCommunityPhotoPath('https://xyz.supabase.co/community-photos/')).toBeNull();
  });
});
