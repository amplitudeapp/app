import { describe, expect, it } from 'vitest';
import { reconcileScheduledSessions, splitScheduledSessions } from './scheduledSessions';
import type { ScheduledSession, SessionLog } from '../types';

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

/** Same shape, but the video is chosen explicitly: reconciliation matches on it. */
function makePlan(scheduledDate: string, videoId: string, id: string): ScheduledSession {
  return { ...makeSession(scheduledDate, id), videoId } as ScheduledSession;
}

function makeLog(videoId: string, completedAt: string, id = `${videoId}@${completedAt}`): SessionLog {
  return {
    id,
    userId: 'user-1',
    videoId,
    programId: 'prog-1',
    completedAt,
    durationSeconds: 1200,
  } as SessionLog;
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

  it('drops misses older than the age limit when one is given', () => {
    const { overdue } = splitScheduledSessions(
      [makeSession('2026-07-04'), makeSession('2026-09-02'), makeSession('2026-08-20')],
      NOW,
      { maxOverdueDays: 14 }
    );

    expect(overdue.map((s) => s.scheduledDate)).toEqual(['2026-09-02']);
  });

  it('keeps a miss that falls exactly on the age limit', () => {
    const { overdue } = splitScheduledSessions([makeSession('2026-08-26')], NOW, {
      maxOverdueDays: 14,
    });

    expect(overdue.map((s) => s.scheduledDate)).toEqual(['2026-08-26']);
  });

  it('never drops an upcoming session, whatever the age limit', () => {
    const { upcoming } = splitScheduledSessions([makeSession('2026-12-25')], NOW, {
      maxOverdueDays: 1,
    });

    expect(upcoming.map((s) => s.scheduledDate)).toEqual(['2026-12-25']);
  });
});

describe('reconcileScheduledSessions', () => {
  it('counts a session done when the video was watched on the planned day', () => {
    const { doneIds } = reconcileScheduledSessions(
      [makePlan('2026-09-07', 'video-hanches', 'plan-1')],
      [makeLog('video-hanches', '2026-09-07T18:00:00.000Z')]
    );

    expect(doneIds).toEqual(['plan-1']);
  });

  /**
   * Alix planned a session, skipped the day, then did it the next morning from
   * the catalogue instead of tapping the planned row. The app only called
   * completeScheduled when the session was opened from the plan, so her home
   * screen kept asking for a session she had already done.
   */
  it('counts a session done when the member caught up the next day (regression)', () => {
    const { doneIds } = reconcileScheduledSessions(
      [makePlan('2026-09-07', 'video-hanches', 'plan-1')],
      [makeLog('video-hanches', '2026-09-08T09:30:00.000Z')]
    );

    expect(doneIds).toEqual(['plan-1']);
  });

  it('ignores a log recorded before the session was planned', () => {
    const { doneIds } = reconcileScheduledSessions(
      [makePlan('2026-09-07', 'video-hanches', 'plan-1')],
      [makeLog('video-hanches', '2026-09-01T12:00:00.000Z')]
    );

    expect(doneIds).toEqual([]);
  });

  it('ignores a log for another video', () => {
    const { doneIds } = reconcileScheduledSessions(
      [makePlan('2026-09-07', 'video-hanches', 'plan-1')],
      [makeLog('video-dos', '2026-09-08T12:00:00.000Z')]
    );

    expect(doneIds).toEqual([]);
  });

  /**
   * A member who plans the same warm-up every Monday and does it once must not
   * see the whole month cleared by that single log.
   */
  it('never lets one log clear several plans for the same video', () => {
    const mondays = [
      makePlan('2026-09-07', 'video-echauffement', 'plan-1'),
      makePlan('2026-09-14', 'video-echauffement', 'plan-2'),
      makePlan('2026-09-21', 'video-echauffement', 'plan-3'),
    ];

    const { doneIds } = reconcileScheduledSessions(mondays, [
      makeLog('video-echauffement', '2026-09-22T12:00:00.000Z'),
    ]);

    expect(doneIds).toEqual(['plan-1']);
  });

  it('pairs each log with a different plan when the member did catch up twice', () => {
    const mondays = [
      makePlan('2026-09-07', 'video-echauffement', 'plan-1'),
      makePlan('2026-09-14', 'video-echauffement', 'plan-2'),
    ];

    const { doneIds } = reconcileScheduledSessions(mondays, [
      makeLog('video-echauffement', '2026-09-08T12:00:00.000Z', 'log-a'),
      makeLog('video-echauffement', '2026-09-15T12:00:00.000Z', 'log-b'),
    ]);

    expect(doneIds).toEqual(['plan-1', 'plan-2']);
  });

  it('leaves alone anything that is not still planned', () => {
    const done = {
      ...makePlan('2026-09-07', 'video-hanches', 'plan-1'),
      status: 'completed',
    } as ScheduledSession;

    const { doneIds } = reconcileScheduledSessions(
      [done],
      [makeLog('video-hanches', '2026-09-08T12:00:00.000Z')]
    );

    expect(doneIds).toEqual([]);
  });

  it('returns nothing for a member with no history', () => {
    expect(reconcileScheduledSessions([makePlan('2026-09-07', 'v', 'plan-1')], [])).toEqual({
      doneIds: [],
    });
    expect(reconcileScheduledSessions([], [makeLog('v', '2026-09-08T12:00:00.000Z')])).toEqual({
      doneIds: [],
    });
  });

  /**
   * The invariant that protects the pairing: however many plans and logs exist,
   * a log can validate at most one plan, so we can never mark more sessions
   * done than the member actually watched.
   */
  it.each([
    { plans: 1, logs: 1 },
    { plans: 4, logs: 1 },
    { plans: 1, logs: 4 },
    { plans: 5, logs: 3 },
    { plans: 3, logs: 5 },
    { plans: 12, logs: 7 },
  ])('validates at most min(plans, logs) sessions (%o)', ({ plans, logs }) => {
    const planned = Array.from({ length: plans }, (_, i) =>
      makePlan(`2026-09-${String(i + 1).padStart(2, '0')}`, 'video-x', `plan-${i}`)
    );
    const history = Array.from({ length: logs }, (_, i) =>
      makeLog('video-x', `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00.000Z`, `log-${i}`)
    );

    const { doneIds } = reconcileScheduledSessions(planned, history);

    expect(doneIds.length).toBe(Math.min(plans, logs));
    expect(new Set(doneIds).size).toBe(doneIds.length);
  });
});
