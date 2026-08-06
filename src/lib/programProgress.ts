import { endOfWeek, isWithinInterval, startOfWeek } from 'date-fns';
import { Program, SessionLog, Video } from '../types';

/** Objectif affiché sur l'accueil et dans la philosophie produit */
export const WEEKLY_SESSION_GOAL = 3;

/**
 * How many times the whole program has been repeated, driven by its
 * least-completed session: a program is only one cycle further along once every
 * required session has been done again. Repeating the same session does not
 * move it forward on its own.
 */
export function computeProgramCycles(sessionVideos: Video[], logs: SessionLog[]): number {
  if (sessionVideos.length === 0) return 0;

  const countByVideoId = new Map<string, number>(sessionVideos.map((video) => [video.id, 0]));
  for (const log of logs) {
    const count = countByVideoId.get(log.videoId);
    if (count !== undefined) {
      countByVideoId.set(log.videoId, count + 1);
    }
  }

  return Math.min(...countByVideoId.values());
}

/**
 * Logs completed during the current Monday–Sunday week. Used both for the
 * weekly goal and to decide which sessions show as done this week — without it
 * a session stays ticked forever once it has been played.
 */
export function filterLogsInCurrentWeek(
  logs: SessionLog[],
  now: Date = new Date()
): SessionLog[] {
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  return logs.filter((log) =>
    isWithinInterval(new Date(log.completedAt), { start: weekStart, end: weekEnd })
  );
}

/** A program with no duration set must never be reported as finished. */
export function getProgramDurationWeeks(program: Pick<Program, 'durationWeeks'>): number {
  return Number.isFinite(program.durationWeeks) && program.durationWeeks > 0
    ? program.durationWeeks
    : 0;
}

export interface OverallSessionStats {
  totalSessions: number;
  averageDurationSeconds: number;
  sessionsThisWeek: number;
}

/**
 * Counts every session the user logged, whatever the program — the same scope
 * as the Stats tab. The home tiles used to be scoped to the active program and
 * to its last restart, which is why the two screens disagreed.
 */
export function computeOverallSessionStats(
  logs: SessionLog[],
  now: Date = new Date()
): OverallSessionStats {
  const totalSessions = logs.length;
  const averageDurationSeconds =
    totalSessions > 0
      ? Math.round(logs.reduce((sum, log) => sum + log.durationSeconds, 0) / totalSessions)
      : 0;

  return {
    totalSessions,
    averageDurationSeconds,
    sessionsThisWeek: filterLogsInCurrentWeek(logs, now).length,
  };
}

export interface ProgramProgressStats {
  /** Séances réalisées / séances attendues sur toute la durée du programme (0–1) */
  programProgress: number;
  /** Répétitions complètes du programme achevées */
  cyclesCompleted: number;
  /** Séances enregistrées cette semaine (lun–dim) / objectif hebdo (0–1) */
  weeklyProgress: number;
  currentWeek: number;
  completedVideos: number;
  totalVideos: number;
  sessionsThisWeek: number;
  totalProgramSessions: number;
  averageDurationSeconds: number;
}

export function computeProgramProgress(
  program: Program,
  videos: Video[],
  logs: SessionLog[]
): ProgramProgressStats {
  const programLogs = logs.filter(
    (l) => l.programId === program.id || videos.some((v) => v.id === l.videoId)
  );
  const programVideoIds = new Set(videos.map((v) => v.id));
  const publishedVideos = videos.filter((v) => v.status !== 'draft');
  const totalVideos = publishedVideos.length;

  const completedVideoIds = new Set<string>();
  for (const log of programLogs) {
    if (programVideoIds.has(log.videoId)) {
      completedVideoIds.add(log.videoId);
    }
  }
  const completedVideos = completedVideoIds.size;

  // The program is meant to be repeated every week for its whole duration, so
  // progress spans durationWeeks passes over every session — not a single one.
  const durationWeeks = getProgramDurationWeeks(program);
  const cyclesCompleted = computeProgramCycles(publishedVideos, programLogs);
  const sessionsExpected = totalVideos * durationWeeks;
  const sessionsDone = programLogs.filter((l) => programVideoIds.has(l.videoId)).length;
  const programProgress =
    sessionsExpected > 0 ? Math.min(1, sessionsDone / sessionsExpected) : 0;

  const currentWeek =
    durationWeeks > 0 ? Math.min(cyclesCompleted + 1, durationWeeks) : 1;

  const sessionsThisWeek = filterLogsInCurrentWeek(programLogs).length;

  const weeklyProgress = Math.min(1, sessionsThisWeek / WEEKLY_SESSION_GOAL);

  const averageDurationSeconds =
    programLogs.length > 0
      ? Math.round(
          programLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / programLogs.length
        )
      : 0;

  return {
    programProgress,
    cyclesCompleted,
    weeklyProgress,
    currentWeek,
    completedVideos,
    totalVideos,
    sessionsThisWeek,
    totalProgramSessions: programLogs.length,
    averageDurationSeconds,
  };
}
