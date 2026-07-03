import type { SessionType } from '../types';

export function isVideoOnlySessionType(type: SessionType): boolean {
  return type === 'signature' || type === 'mobility';
}
