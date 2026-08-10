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
    tracksProgress: true,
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
    // durationWeeks 1 so that a single pass is a full cycle — the point here is
    // the videoId match, not the number of repetitions.
    const program = makeProgram({ durationWeeks: 1 });
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('v1'), makeLog('v2', { programId: 'other-program' })];

    expect(isProgramComplete(program, videos, logs)).toBe(true);
  });
});

describe('isProgramComplete over a multi-week program (RETOURS-3)', () => {
  // Reported by the client: doing the 3 sessions once flagged the 12-week
  // Signature program as finished, while the concept is to repeat them weekly.
  const program = makeProgram({ durationWeeks: 12, signatureSessionIds: ['v1', 'v2', 'v3'] });
  const videos = [makeVideo('v1'), makeVideo('v2'), makeVideo('v3')];

  function logsForCycles(cycles: number): SessionLog[] {
    return Array.from({ length: cycles }).flatMap((_, cycle) =>
      videos.map((video) => ({
        ...makeLog(video.id),
        id: `log-${video.id}-${cycle}`,
        completedAt: new Date(Date.UTC(2026, 7, 3 + cycle * 7)).toISOString(),
      }))
    );
  }

  it('is not complete after a single pass over every session', () => {
    expect(isProgramComplete(program, videos, logsForCycles(1))).toBe(false);
  });

  it('is not complete after 11 of the 12 weekly cycles', () => {
    expect(isProgramComplete(program, videos, logsForCycles(11))).toBe(false);
  });

  it('is complete once every session has been done 12 times', () => {
    expect(isProgramComplete(program, videos, logsForCycles(12))).toBe(true);
  });

  it('is driven by the least-repeated session, not the most-repeated one', () => {
    const logs = [
      ...logsForCycles(12).filter((log) => log.videoId !== 'v3'),
      { ...makeLog('v3'), id: 'log-v3-only-once' },
    ];

    expect(isProgramComplete(program, videos, logs)).toBe(false);
  });

  it('never reports complete when the duration is missing or invalid', () => {
    const broken = makeProgram({ durationWeeks: 0, signatureSessionIds: ['v1'] });

    expect(isProgramComplete(broken, [makeVideo('v1')], [makeLog('v1')])).toBe(false);
  });

  // A course library has no end: members pick what they need, whenever they
  // need it. Only the "Programmes signatures" section can ever be finished.
  it('never reports a course library as complete, however many sessions are logged', () => {
    const catalogue = makeProgram({
      id: 'prog-hip-mobility',
      methodId: 'meth-hip-mobility',
      title: 'Mobilité de hanches',
      durationWeeks: 6,
      tracksProgress: false,
      signatureSessionIds: ['v1', 'v2'],
    });
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = Array.from({ length: 6 }).flatMap(() => [makeLog('v1'), makeLog('v2')]);

    expect(isProgramComplete(catalogue, videos, logs)).toBe(false);
  });

  it('still completes the tracked section once every session has been repeated', () => {
    const tracked = makeProgram({ durationWeeks: 2, signatureSessionIds: ['v1', 'v2'] });
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('v1'), makeLog('v1'), makeLog('v2'), makeLog('v2')];

    expect(isProgramComplete(tracked, videos, logs)).toBe(true);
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
