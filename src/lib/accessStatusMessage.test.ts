import { describe, expect, it } from 'vitest';
import { accessMessageKey } from './accessStatusMessage';

describe('accessMessageKey', () => {
  it('N3: a paid UAE subscription waiting for support tells the member to contact support, not "expired"', () => {
    expect(accessMessageKey('pending_support')).toBe('access.pendingSupportBody');
  });

  it.each([undefined, null, 'none', 'expired', 'active', 'trial', 'pending', 'anything'])(
    'transition: every other status keeps the expired message (%s)',
    (status) => {
      expect(accessMessageKey(status)).toBe('access.expiredBody');
    }
  );
});
