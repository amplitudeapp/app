import { describe, expect, it, vi } from 'vitest';

// activePrograms pulls in AsyncStorage (native) and the Supabase content
// service through sibling modules. isProgramComplete itself is pure, so we stub
// the native edges to keep it testable in Node.
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock('../services/supabase/content', () => ({
  contentService: { getProgramSessions: vi.fn() },
}));

import { isProgramComplete, resolveActiveProgramIds } from './activePrograms';
import type { Program, SessionLog, Video } from '../types';

/**
 * Transition tests — isProgramComplete is the function RETOURS-3 rewrites
 * (today one pass over every video marks the program as finished). These lock
 * the surrounding rules that must survive: a program with no session video is
 * never complete, and logs are matched by programId OR videoId.
 */

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'prog-signature',
    methodId: 'method-1',
    title: 'Programme Signature',
    subtitle: '',
    goal: 'split' as Program['goal'],
    description: '',
    durationWeeks: 12,
    coverImageUrl: '',
    tagline: '',
    signatureSessionId: '',
    signatureSessionIds: ['v1', 'v2'],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: ['signature'],
    sortOrder: 0,
    ...overrides,
  };
}

function makeVideo(id: string): Video {
  return {
    id,
    title: id,
    description: '',
    durationSeconds: 1800,
    requiresEquipment: false,
    thumbnailUrl: '',
    vimeoVideoId: '',
    type: 'signature' as Video['type'],
    programId: 'prog-signature',
    weekNumber: 1,
    orderInWeek: 1,
    status: 'published',
  };
}

function makeLog(videoId: string, overrides: Partial<SessionLog> = {}): SessionLog {
  return {
    id: `log-${videoId}`,
    userId: 'user-1',
    videoId,
    programId: 'prog-signature',
    completedAt: '2026-08-03T09:00:00.000Z',
    durationSeconds: 1800,
    ...overrides,
  };
}

describe('isProgramComplete', () => {
  it('is never complete when the program has no session video', () => {
    expect(isProgramComplete(makeProgram({ signatureSessionIds: [] }), [], [])).toBe(false);
  });

  it('is not complete while a session video has no log', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('v1')];

    expect(isProgramComplete(makeProgram(), videos, logs)).toBe(false);
  });

  it('ignores logs from another program that do not match a session video', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('other-video', { programId: 'other-program' }), makeLog('v1')];

    expect(isProgramComplete(makeProgram(), videos, logs)).toBe(false);
  });

  it('counts a log matching a session video even when its programId differs', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('v1'), makeLog('v2', { programId: 'other-program' })];

    expect(isProgramComplete(makeProgram(), videos, logs)).toBe(true);
  });
});

describe('resolveActiveProgramIds', () => {
  it('returns an empty list without a user', () => {
    expect(resolveActiveProgramIds(null)).toEqual([]);
  });

  it('prefers activeProgramIds over currentProgramId', () => {
    expect(
      resolveActiveProgramIds({ activeProgramIds: ['a', 'b'], currentProgramId: 'c' })
    ).toEqual(['a', 'b']);
  });

  it('falls back to currentProgramId when no active list exists', () => {
    expect(resolveActiveProgramIds({ activeProgramIds: [], currentProgramId: 'c' })).toEqual(['c']);
  });
});
