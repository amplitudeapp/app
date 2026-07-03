import { endOfWeek, isWithinInterval, startOfWeek } from 'date-fns';
import { Program, SessionLog, Video } from '../types';

/** Objectif affiché sur l'accueil et dans la philosophie produit */
export const WEEKLY_SESSION_GOAL = 3;

export interface ProgramProgressStats {
  /** Vidéos distinctes du programme terminées / total publié (0–1) */
  programProgress: number;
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
  const programProgress =
    totalVideos > 0 ? Math.min(1, completedVideos / totalVideos) : 0;

  const weekNumbers = [...new Set(publishedVideos.map((v) => v.weekNumber))].sort(
    (a, b) => a - b
  );
  let currentWeek = 1;
  if (weekNumbers.length === 0) {
    currentWeek = 1;
  } else {
    let foundIncomplete = false;
    for (const w of weekNumbers) {
      const weekVideos = publishedVideos.filter((v) => v.weekNumber === w);
      const weekComplete =
        weekVideos.length > 0 &&
        weekVideos.every((v) => completedVideoIds.has(v.id));
      if (!weekComplete) {
        currentWeek = w;
        foundIncomplete = true;
        break;
      }
    }
    if (!foundIncomplete) {
      currentWeek = program.durationWeeks;
    }
  }

  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const sessionsThisWeek = programLogs.filter((l) =>
    isWithinInterval(new Date(l.completedAt), { start: weekStart, end: weekEnd })
  ).length;

  const weeklyProgress = Math.min(1, sessionsThisWeek / WEEKLY_SESSION_GOAL);

  const averageDurationSeconds =
    programLogs.length > 0
      ? Math.round(
          programLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / programLogs.length
        )
      : 0;

  return {
    programProgress,
    weeklyProgress,
    currentWeek,
    completedVideos,
    totalVideos,
    sessionsThisWeek,
    totalProgramSessions: programLogs.length,
    averageDurationSeconds,
  };
}
