export type AccessMessageKey = 'access.expiredBody' | 'access.pendingSupportBody';

/** A paid subscription that support must link is not an expired access. */
export function accessMessageKey(status: string | null | undefined): AccessMessageKey {
  return status === 'pending_support' ? 'access.pendingSupportBody' : 'access.expiredBody';
}
