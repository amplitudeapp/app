import { describe, expect, it } from 'vitest';
import { splitScheduledSessions } from './scheduledSessions';
import type { ScheduledSession } from '../types';

function makeSession(date: string, id = date): ScheduledSession {
  return {
    id,
    userId: 'user-1',
    videoId: `video-${id}`,
    programId: 'prog-1',
    scheduledDate: date,
    status: 'planned',
    videoTitle: 'Cours signature | séance 1',
  } as ScheduledSession;
}

const NOW = new Date('2026-09-09T10:00:00.000Z');

describe('splitScheduledSessions', () => {
  it('separates what is late from what is coming', () => {
    const { overdue, upcoming } = splitScheduledSessions(
      [makeSession('2026-09-14'), makeSession('2026-07-04'), makeSession('2026-09-20')],
      NOW
    );

    expect(overdue.map((s) => s.scheduledDate)).toEqual(['2026-07-04']);
    expect(upcoming.map((s) => s.scheduledDate)).toEqual(['2026-09-14', '2026-09-20']);
  });

  it("counts today's session as upcoming, not late", () => {
    const { overdue, upcoming } = splitScheduledSessions([makeSession('2026-09-09')], NOW);

    expect(overdue).toHaveLength(0);
    expect(upcoming.map((s) => s.scheduledDate)).toEqual(['2026-09-09']);
  });

  it('shows the most recent misses first, not the oldest', () => {
    const { overdue } = splitScheduledSessions(
      [makeSession('2026-07-04'), makeSession('2026-08-20'), makeSession('2026-07-14')],
      NOW
    );

    expect(overdue.map((s) => s.scheduledDate)).toEqual([
      '2026-08-20',
      '2026-07-14',
      '2026-07-04',
    ]);
  });

  it('ignores anything that is not still planned', () => {
    const done = { ...makeSession('2026-07-04'), status: 'completed' } as ScheduledSession;
    const cancelled = { ...makeSession('2026-09-14'), status: 'cancelled' } as ScheduledSession;

    const { overdue, upcoming } = splitScheduledSessions([done, cancelled], NOW);

    expect(overdue).toHaveLength(0);
    expect(upcoming).toHaveLength(0);
  });

  /**
   * The bug Mylène reported: the home screen sorted every planned session by
   * date ascending and kept the first ones, so a member who had planned in July
   * saw July for ever and never the sessions coming up.
   */
  it('never puts a July session ahead of next week (regression)', () => {
    const july = ['2026-07-04', '2026-07-14', '2026-07-20'].map((d) => makeSession(d));
    const nextWeek = makeSession('2026-09-14');

    const { upcoming } = splitScheduledSessions([...july, nextWeek], NOW);

    expect(upcoming[0].scheduledDate).toBe('2026-09-14');
    expect(upcoming.some((s) => s.scheduledDate.startsWith('2026-07'))).toBe(false);
  });

  it('handles a member with nothing planned', () => {
    expect(splitScheduledSessions([], NOW)).toEqual({ overdue: [], upcoming: [] });
  });
});
