import { contentService } from '../services/supabase/content';
import { computeProgramCycles, getProgramDurationWeeks } from './programProgress';
import { filterLogsForProgramRun, getProgramRestartAt, restartProgram } from './programRestart';
import { getProgramSessionVideos } from './programSessions';
import type { Program, SessionLog, User, Video } from '../types';

export function resolveActiveProgramIds(
  user: Pick<User, 'activeProgramIds' | 'currentProgramId'> | null | undefined
): string[] {
  if (!user) return [];
  if (user.activeProgramIds?.length) return user.activeProgramIds;
  if (user.currentProgramId) return [user.currentProgramId];
  return [];
}

/**
 * A program is finished once every session has been repeated as many times as
 * the program lasts — not after a single pass over each of them.
 *
 * A course library is never finished: there is no path through it to complete,
 * members just pick what they need.
 */
export function isProgramComplete(
  program: Program,
  videos: Video[],
  logs: SessionLog[]
): boolean {
  if (program.tracksProgress === false) return false;

  const sessionVideos = getProgramSessionVideos(program, videos);
  if (sessionVideos.length === 0) return false;

  const durationWeeks = getProgramDurationWeeks(program);
  if (durationWeeks === 0) return false;

  return computeProgramCycles(sessionVideos, logs) >= durationWeeks;
}

function sortProgramsByRecentActivity(programIds: string[], logs: SessionLog[]): string[] {
  const lastActivity = (programId: string) => {
    const timestamps = logs
      .filter((log) => log.programId === programId)
      .map((log) => new Date(log.completedAt).getTime());
    return timestamps.length ? Math.max(...timestamps) : 0;
  };

  return [...programIds].sort((a, b) => lastActivity(a) - lastActivity(b));
}

async function isProgramIncomplete(
  programId: string,
  logs: SessionLog[]
): Promise<boolean> {
  const { program, videos } = await contentService.getProgramSessions(programId);
  if (!program) return false;

  const restartAt = await getProgramRestartAt(programId);
  const runLogs = filterLogsForProgramRun(restartAt, logs);
  return !isProgramComplete(program, videos, runLogs);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];

  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return results;
}

/** Limite les programmes vérifiés pour ne pas saturer le réseau au démarrage. */
function getSyncCandidateIds(user: User, logs: SessionLog[]): string[] {
  const stored = resolveActiveProgramIds(user);
  if (stored.length > 0) {
    return stored;
  }

  const recentProgramIds = [
    ...new Set(
      logs
        .slice(0, 20)
        .map((log) => log.programId)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  return recentProgramIds.slice(0, 6);
}

export async function syncActiveProgramsFromLogs(
  user: User,
  logs: SessionLog[],
  updateUser: (updates: Partial<User>) => Promise<void>
): Promise<string[]> {
  const stored = resolveActiveProgramIds(user);
  const candidateIds = getSyncCandidateIds(user, logs);

  if (candidateIds.length === 0) {
    return stored;
  }

  const checks = await mapWithConcurrency(candidateIds, 2, async (programId) =>
    (await isProgramIncomplete(programId, logs)) ? programId : null
  );
  const incomplete = checks.filter((id): id is string => Boolean(id));

  const activeProgramIds = sortProgramsByRecentActivity(incomplete, logs);
  const currentProgramId = activeProgramIds[activeProgramIds.length - 1] ?? null;

  const storedKey = stored.join('|');
  const nextKey = activeProgramIds.join('|');
  if (storedKey !== nextKey || user.currentProgramId !== currentProgramId) {
    await updateUser({ activeProgramIds, currentProgramId });
  }

  return activeProgramIds;
}

export async function registerProgramActivity(
  user: User,
  programId: string,
  updateUser: (updates: Partial<User>) => Promise<void>
): Promise<void> {
  if (!programId) return;

  const current = resolveActiveProgramIds(user);
  const activeProgramIds = [...current.filter((id) => id !== programId), programId];

  const storedKey = current.join('|');
  const nextKey = activeProgramIds.join('|');
  if (storedKey === nextKey && user.currentProgramId === programId) return;

  await updateUser({
    activeProgramIds,
    currentProgramId: programId,
  });
}

export async function restartProgramActivity(
  user: User,
  programId: string,
  updateUser: (updates: Partial<User>) => Promise<void>
): Promise<void> {
  if (!programId) return;
  await restartProgram(programId);
  await registerProgramActivity(user, programId, updateUser);
}

export async function resolveProgramIdForVideo(
  videoId: string,
  fallbackProgramId?: string | null
): Promise<string | null> {
  if (fallbackProgramId) return fallbackProgramId;

  const video = await contentService.getVideoById(videoId);
  return video?.programId ?? null;
}
