import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeOverallSessionStats,
  computeProgramProgress,
  filterLogsInCurrentWeek,
  WEEKLY_SESSION_GOAL,
} from './programProgress';
import type { Program, SessionLog, Video } from '../types';

/**
 * Transition tests — these capture behaviour that must survive the 12-week
 * program rework (RETOURS-3). They deliberately avoid asserting the exact
 * progress ratio, which is the part scheduled to change.
 */

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'prog-signature',
    methodId: 'method-1',
    title: 'Programme Signature',
    subtitle: 'Tous niveaux',
    goal: 'split' as Program['goal'],
    description: '',
    durationWeeks: 12,
    coverImageUrl: '',
    tagline: '',
    signatureSessionId: '',
    signatureSessionIds: [],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: [],
    sortOrder: 0,
    ...overrides,
  };
}

function makeVideo(id: string, overrides: Partial<Video> = {}): Video {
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
    ...overrides,
  };
}

function makeLog(videoId: string, completedAt: string, durationSeconds = 1800): SessionLog {
  return {
    id: `log-${videoId}-${completedAt}`,
    userId: 'user-1',
    videoId,
    programId: 'prog-signature',
    completedAt,
    durationSeconds,
  };
}

const MONDAY = '2026-08-03T09:00:00.000Z';

describe('computeOverallSessionStats', () => {
  const now = new Date('2026-08-05T12:00:00.000Z');

  it('counts every session whatever its program (RETOURS-1)', () => {
    const logs = [
      makeLog('v1', '2026-08-03T12:00:00.000Z'),
      { ...makeLog('v2', '2026-08-04T12:00:00.000Z'), programId: 'another-program' },
      { ...makeLog('v3', '2026-07-20T12:00:00.000Z'), programId: 'a-third-program' },
    ];

    expect(computeOverallSessionStats(logs, now).totalSessions).toBe(3);
  });

  it('averages the duration across all sessions', () => {
    const logs = [
      makeLog('v1', '2026-08-03T12:00:00.000Z', 1200),
      makeLog('v2', '2026-08-04T12:00:00.000Z', 1800),
    ];

    expect(computeOverallSessionStats(logs, now).averageDurationSeconds).toBe(1500);
  });

  it('reports zeroes rather than crashing without any session', () => {
    expect(computeOverallSessionStats([], now)).toEqual({
      totalSessions: 0,
      averageDurationSeconds: 0,
      sessionsThisWeek: 0,
    });
  });

  it('counts this week across programs too', () => {
    const logs = [
      makeLog('v1', '2026-08-03T12:00:00.000Z'),
      { ...makeLog('v2', '2026-08-04T12:00:00.000Z'), programId: 'another-program' },
      makeLog('v3', '2026-07-20T12:00:00.000Z'),
    ];

    expect(computeOverallSessionStats(logs, now).sessionsThisWeek).toBe(2);
  });
});

describe('filterLogsInCurrentWeek', () => {
  // The window is a Monday–Sunday week in the device's local timezone, which is
  // what a user expects. Dates here stay away from midnight so the assertions
  // hold whatever timezone the test runs in.
  const now = new Date('2026-08-05T12:00:00.000Z'); // Wednesday

  it('keeps a session played earlier this week', () => {
    const kept = filterLogsInCurrentWeek([makeLog('v1', '2026-08-03T12:00:00.000Z')], now);

    expect(kept).toHaveLength(1);
  });

  it('drops a session played the previous week', () => {
    expect(filterLogsInCurrentWeek([makeLog('v1', '2026-07-30T12:00:00.000Z')], now)).toEqual([]);
  });

  it('drops a session played next week', () => {
    expect(filterLogsInCurrentWeek([makeLog('v1', '2026-08-11T12:00:00.000Z')], now)).toEqual([]);
  });
});

describe('computeProgramProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Wednesday of the week starting Monday 2026-08-03
    vi.setSystemTime(new Date('2026-08-05T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores draft videos when counting the program total', () => {
    const videos = [
      makeVideo('v1'),
      makeVideo('v2'),
      makeVideo('v3-draft', { status: 'draft' }),
    ];

    const stats = computeProgramProgress(makeProgram(), videos, []);

    expect(stats.totalVideos).toBe(2);
  });

  it('counts a log belonging to the program even when its videoId is unknown', () => {
    const videos = [makeVideo('v1')];
    const logs = [makeLog('deleted-video', MONDAY)];

    const stats = computeProgramProgress(makeProgram(), videos, logs);

    expect(stats.totalProgramSessions).toBe(1);
  });

  it('counts a log matching a program video even when programId differs', () => {
    const videos = [makeVideo('v1')];
    const logs = [{ ...makeLog('v1', MONDAY), programId: 'other-program' }];

    const stats = computeProgramProgress(makeProgram(), videos, logs);

    expect(stats.totalProgramSessions).toBe(1);
  });

  it('never reports a progress ratio above 1', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [
      makeLog('v1', MONDAY),
      makeLog('v1', '2026-08-04T09:00:00.000Z'),
      makeLog('v2', MONDAY),
      makeLog('v2', '2026-08-04T10:00:00.000Z'),
    ];

    const stats = computeProgramProgress(makeProgram(), videos, logs);

    expect(stats.programProgress).toBeLessThanOrEqual(1);
    expect(stats.weeklyProgress).toBeLessThanOrEqual(1);
  });

  it('reports zero progress for a program with no published video', () => {
    const stats = computeProgramProgress(makeProgram(), [], []);

    expect(stats.totalVideos).toBe(0);
    expect(stats.programProgress).toBe(0);
  });

  it('averages the duration of the program logs only', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [makeLog('v1', MONDAY, 1200), makeLog('v2', MONDAY, 1800)];

    const stats = computeProgramProgress(makeProgram(), videos, logs);

    expect(stats.averageDurationSeconds).toBe(1500);
  });

  it('reports a zero average when the program has no log yet', () => {
    const stats = computeProgramProgress(makeProgram(), [makeVideo('v1')], []);

    expect(stats.averageDurationSeconds).toBe(0);
  });

  it('spreads progress over the whole program duration, not a single pass (RETOURS-3)', () => {
    const videos = [makeVideo('v1'), makeVideo('v2'), makeVideo('v3')];
    const onePass = videos.map((v) => makeLog(v.id, MONDAY));

    const stats = computeProgramProgress(makeProgram({ durationWeeks: 12 }), videos, onePass);

    expect(stats.cyclesCompleted).toBe(1);
    expect(stats.currentWeek).toBe(2);
    expect(stats.programProgress).toBeCloseTo(1 / 12);
  });

  it('reaches full progress only once every session has been repeated each week', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = Array.from({ length: 4 }).flatMap((_, cycle) =>
      videos.map((v) => makeLog(v.id, `2026-08-0${cycle + 1}T09:00:00.000Z`))
    );

    const stats = computeProgramProgress(makeProgram({ durationWeeks: 4 }), videos, logs);

    expect(stats.cyclesCompleted).toBe(4);
    expect(stats.programProgress).toBe(1);
    expect(stats.currentWeek).toBe(4);
  });

  it('counts cycles from the least-repeated session', () => {
    const videos = [makeVideo('v1'), makeVideo('v2')];
    const logs = [
      makeLog('v1', MONDAY),
      makeLog('v1', '2026-08-04T09:00:00.000Z'),
      makeLog('v1', '2026-08-05T09:00:00.000Z'),
      makeLog('v2', MONDAY),
    ];

    const stats = computeProgramProgress(makeProgram({ durationWeeks: 12 }), videos, logs);

    expect(stats.cyclesCompleted).toBe(1);
  });

  it('stays at zero progress when the program has no valid duration', () => {
    const videos = [makeVideo('v1')];
    const stats = computeProgramProgress(
      makeProgram({ durationWeeks: 0 }),
      videos,
      [makeLog('v1', MONDAY)]
    );

    expect(stats.programProgress).toBe(0);
    expect(stats.currentWeek).toBe(1);
  });

  it('counts only the sessions of the current calendar week (Monday to Sunday)', () => {
    const videos = [makeVideo('v1')];
    const logs = [
      makeLog('v1', '2026-07-31T09:00:00.000Z'), // previous week
      makeLog('v1', MONDAY), // this week
      makeLog('v1', '2026-08-05T08:00:00.000Z'), // this week
    ];

    const stats = computeProgramProgress(makeProgram(), videos, logs);

    expect(stats.sessionsThisWeek).toBe(2);
    expect(stats.weeklyProgress).toBeCloseTo(2 / WEEKLY_SESSION_GOAL);
  });
});
