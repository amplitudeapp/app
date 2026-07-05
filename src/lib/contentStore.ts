import AsyncStorage from '@react-native-async-storage/async-storage';
import { contentService } from '../services/supabase/content';
import { invalidateContentCache } from './contentCache';
import { Method, Program, Video } from '../types';

const METHODS_DISK_KEY = 'content_cache:methods_v1';
const PROGRAMS_BY_METHOD_DISK_KEY = 'content_cache:programs_by_method_v1';

type ListState<T> = {
  data: T;
  loading: boolean;
};

const methodsListeners = new Set<() => void>();
let methodsState: ListState<Method[]> = { data: [], loading: false };
let methodsLoad: Promise<Method[]> | null = null;

const videosListeners = new Set<() => void>();
let videosState: ListState<Video[]> = { data: [], loading: false };
let videosLoad: Promise<Video[]> | null = null;

const programListeners = new Map<string, Set<() => void>>();
const programStates = new Map<string, ListState<{ program?: Program; videos: Video[] }>>();
const programLoads = new Map<string, Promise<{ program?: Program; videos: Video[] }>>();

const programsByMethodListeners = new Map<string, Set<() => void>>();
const programsByMethodStates = new Map<string, ListState<Program[]>>();
const programsByMethodLoads = new Map<string, Promise<Program[]>>();

const EMPTY_PROGRAM_SNAPSHOT: ListState<{ program?: Program; videos: Video[] }> = {
  data: { videos: [] },
  loading: false,
};

// Évite de relancer un fetch réseau à chaque montage d'écran quand le
// stale-while-revalidate vient de tourner (ex: sheet ouverte/fermée en boucle).
const MIN_BACKGROUND_REFRESH_INTERVAL_MS = 60 * 1000;
const lastBackgroundRefreshAt = new Map<string, number>();

function shouldBackgroundRefresh(key: string): boolean {
  const now = Date.now();
  const last = lastBackgroundRefreshAt.get(key) ?? 0;
  if (now - last < MIN_BACKGROUND_REFRESH_INTERVAL_MS) return false;
  lastBackgroundRefreshAt.set(key, now);
  return true;
}

function notify(listeners: Set<() => void>) {
  listeners.forEach((listener) => listener());
}

function persistMethods(data: Method[]) {
  if (data.length === 0) return;
  void AsyncStorage.setItem(METHODS_DISK_KEY, JSON.stringify(data));
}

async function hydrateMethodsFromDisk() {
  if (methodsState.data.length > 0) return;

  try {
    const raw = await AsyncStorage.getItem(METHODS_DISK_KEY);
    if (!raw) return;

    const data = JSON.parse(raw) as Method[];
    if (data.length === 0) return;

    methodsState = { data, loading: false };
    notify(methodsListeners);
  } catch {
    // ignore
  }
}

void hydrateMethodsFromDisk();
void hydrateProgramsByMethodFromDisk();

function persistProgramsByMethod(methodId: string, data: Program[]) {
  if (data.length === 0) return;
  void (async () => {
    try {
      const raw = await AsyncStorage.getItem(PROGRAMS_BY_METHOD_DISK_KEY);
      const all = raw ? (JSON.parse(raw) as Record<string, Program[]>) : {};
      all[methodId] = data;
      await AsyncStorage.setItem(PROGRAMS_BY_METHOD_DISK_KEY, JSON.stringify(all));
    } catch {
      // ignore
    }
  })();
}

async function hydrateProgramsByMethodFromDisk(methodId?: string) {
  try {
    const raw = await AsyncStorage.getItem(PROGRAMS_BY_METHOD_DISK_KEY);
    if (!raw) return;

    const all = JSON.parse(raw) as Record<string, Program[]>;
    const methodIds = methodId ? [methodId] : Object.keys(all);

    for (const id of methodIds) {
      const data = all[id];
      if (!data?.length) continue;

      const existing = programsByMethodStates.get(id);
      if (existing?.data.length) continue;

      programsByMethodStates.set(id, { data, loading: false });
      notify(getProgramsByMethodListeners(id));
    }
  } catch {
    // ignore
  }
}

export function subscribeMethods(listener: () => void) {
  methodsListeners.add(listener);
  return () => methodsListeners.delete(listener);
}

export function getMethodsSnapshot(): ListState<Method[]> {
  return methodsState;
}

export async function loadMethods(): Promise<Method[]> {
  await hydrateMethodsFromDisk();

  if (methodsState.data.length > 0) {
    // Stale-while-revalidate : on sert le cache disque tout de suite, mais on
    // relance toujours un fetch réseau en tâche de fond pour que les mises à
    // jour faites dans le SaaS finissent par apparaître (sinon le cache disque
    // ne serait jamais invalidé et resterait figé jusqu'à réinstallation).
    if (shouldBackgroundRefresh('methods')) void refreshMethods();
    return methodsState.data;
  }

  if (methodsLoad) {
    return methodsLoad;
  }

  methodsState = { ...methodsState, loading: true };
  notify(methodsListeners);

  methodsLoad = contentService
    .getMethods()
    .then((data) => {
      methodsState = { data, loading: false };
      methodsLoad = null;
      persistMethods(data);
      notify(methodsListeners);
      return data;
    })
    .catch(() => {
      methodsState = { data: [], loading: false };
      methodsLoad = null;
      notify(methodsListeners);
      return [];
    });

  return methodsLoad;
}

export async function refreshMethods(): Promise<Method[]> {
  invalidateContentCache('methods');
  methodsLoad = null;

  if (methodsState.data.length === 0) {
    return loadMethods();
  }

  methodsLoad = contentService
    .getMethods()
    .then((data) => {
      methodsState = { data, loading: false };
      methodsLoad = null;
      persistMethods(data);
      notify(methodsListeners);
      return data;
    })
    .catch(() => {
      methodsLoad = null;
      return methodsState.data;
    });

  return methodsLoad;
}

export function subscribeVideos(listener: () => void) {
  videosListeners.add(listener);
  return () => videosListeners.delete(listener);
}

export function getVideosSnapshot(): ListState<Video[]> {
  return videosState;
}

export async function loadVideos(): Promise<Video[]> {
  if (videosState.data.length > 0) {
    // Stale-while-revalidate, même logique que loadMethods.
    if (shouldBackgroundRefresh('videos:all')) void refreshVideos();
    return videosState.data;
  }

  if (videosLoad) {
    return videosLoad;
  }

  videosState = { ...videosState, loading: true };
  notify(videosListeners);

  videosLoad = contentService
    .getVideos()
    .then((data) => {
      videosState = { data, loading: false };
      videosLoad = null;
      notify(videosListeners);
      return data;
    })
    .catch(() => {
      videosState = { data: [], loading: false };
      videosLoad = null;
      notify(videosListeners);
      return [];
    });

  return videosLoad;
}

export async function refreshVideos(): Promise<Video[]> {
  invalidateContentCache('videos:all');
  videosLoad = null;

  if (videosState.data.length === 0) {
    return loadVideos();
  }

  videosLoad = contentService
    .getVideos()
    .then((data) => {
      videosState = { data, loading: false };
      videosLoad = null;
      notify(videosListeners);
      return data;
    })
    .catch(() => {
      videosLoad = null;
      return videosState.data;
    });

  return videosLoad;
}

function getProgramListeners(programId: string) {
  let listeners = programListeners.get(programId);
  if (!listeners) {
    listeners = new Set();
    programListeners.set(programId, listeners);
  }
  return listeners;
}

export function subscribeProgram(programId: string, listener: () => void) {
  const listeners = getProgramListeners(programId);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProgramSnapshot(programId: string): ListState<{ program?: Program; videos: Video[] }> {
  if (!programId) return EMPTY_PROGRAM_SNAPSHOT;
  return programStates.get(programId) ?? EMPTY_PROGRAM_SNAPSHOT;
}

export async function loadProgramSessions(
  programId: string
): Promise<{ program?: Program; videos: Video[] }> {
  if (!programId) {
    return { program: undefined, videos: [] };
  }

  const cached = programStates.get(programId);
  if (cached?.data.program) {
    // Stale-while-revalidate, même logique que loadMethods.
    if (shouldBackgroundRefresh(`program-sessions:${programId}`)) void refreshProgramSessions(programId);
    return cached.data;
  }

  const existingLoad = programLoads.get(programId);
  if (existingLoad) {
    return existingLoad;
  }

  programStates.set(programId, { data: { videos: [] }, loading: true });
  notify(getProgramListeners(programId));

  const load = contentService
    .getProgramSessions(programId)
    .then((result) => {
      programStates.set(programId, { data: result, loading: false });
      programLoads.delete(programId);
      notify(getProgramListeners(programId));
      return result;
    })
    .catch(() => {
      programStates.set(programId, { data: { videos: [] }, loading: false });
      programLoads.delete(programId);
      notify(getProgramListeners(programId));
      return { program: undefined, videos: [] };
    });

  programLoads.set(programId, load);
  return load;
}

export async function refreshProgramSessions(
  programId: string
): Promise<{ program?: Program; videos: Video[] }> {
  if (!programId) return { program: undefined, videos: [] };

  invalidateContentCache(`program:${programId}`);
  invalidateContentCache(`program-sessions:${programId}`);
  programLoads.delete(programId);

  const cached = programStates.get(programId);
  if (!cached?.data.program) {
    return loadProgramSessions(programId);
  }

  const load = contentService
    .getProgramSessions(programId)
    .then((result) => {
      programStates.set(programId, { data: result, loading: false });
      programLoads.delete(programId);
      notify(getProgramListeners(programId));
      return result;
    })
    .catch(() => {
      programLoads.delete(programId);
      return cached.data;
    });

  programLoads.set(programId, load);
  return load;
}

const EMPTY_PROGRAMS_SNAPSHOT: ListState<Program[]> = { data: [], loading: false };

function getProgramsByMethodListeners(methodId: string) {
  let listeners = programsByMethodListeners.get(methodId);
  if (!listeners) {
    listeners = new Set();
    programsByMethodListeners.set(methodId, listeners);
  }
  return listeners;
}

export function subscribeProgramsByMethod(methodId: string, listener: () => void) {
  const listeners = getProgramsByMethodListeners(methodId);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProgramsByMethodSnapshot(methodId: string): ListState<Program[]> {
  if (!methodId) return EMPTY_PROGRAMS_SNAPSHOT;
  return programsByMethodStates.get(methodId) ?? EMPTY_PROGRAMS_SNAPSHOT;
}

export async function loadProgramsByMethod(methodId: string): Promise<Program[]> {
  if (!methodId) return [];

  await hydrateProgramsByMethodFromDisk(methodId);

  const cached = programsByMethodStates.get(methodId);
  if (cached && cached.data.length > 0) {
    // Stale-while-revalidate, même logique que loadMethods.
    if (shouldBackgroundRefresh(`programs:${methodId}`)) void refreshProgramsByMethod(methodId);
    return cached.data;
  }

  const existingLoad = programsByMethodLoads.get(methodId);
  if (existingLoad) {
    return existingLoad;
  }

  programsByMethodStates.set(methodId, { data: cached?.data ?? [], loading: true });
  notify(getProgramsByMethodListeners(methodId));

  const load = contentService
    .getProgramsByMethod(methodId)
    .then((data) => {
      programsByMethodStates.set(methodId, { data, loading: false });
      programsByMethodLoads.delete(methodId);
      persistProgramsByMethod(methodId, data);
      notify(getProgramsByMethodListeners(methodId));
      return data;
    })
    .catch(() => {
      const fallback = programsByMethodStates.get(methodId)?.data ?? [];
      programsByMethodStates.set(methodId, { data: fallback, loading: false });
      programsByMethodLoads.delete(methodId);
      notify(getProgramsByMethodListeners(methodId));
      return fallback;
    });

  programsByMethodLoads.set(methodId, load);
  return load;
}

export async function refreshProgramsByMethod(methodId: string): Promise<Program[]> {
  if (!methodId) return [];
  invalidateContentCache(`programs:${methodId}`);
  programsByMethodLoads.delete(methodId);

  const cached = programsByMethodStates.get(methodId);
  if (!cached || cached.data.length === 0) {
    return loadProgramsByMethod(methodId);
  }

  const load = contentService
    .getProgramsByMethod(methodId)
    .then((data) => {
      programsByMethodStates.set(methodId, { data, loading: false });
      programsByMethodLoads.delete(methodId);
      persistProgramsByMethod(methodId, data);
      notify(getProgramsByMethodListeners(methodId));
      return data;
    })
    .catch(() => {
      programsByMethodLoads.delete(methodId);
      return cached.data;
    });

  programsByMethodLoads.set(methodId, load);
  return load;
}

/** Précharge le catalogue sans saturer le réseau au démarrage. */
export async function prefetchContent(
  activeProgramIds?: string[] | null,
  currentProgramId?: string | null
) {
  await loadMethods();

  const programIds =
    activeProgramIds && activeProgramIds.length > 0
      ? activeProgramIds
      : currentProgramId
        ? [currentProgramId]
        : [];

  if (programIds.length > 0) {
    void Promise.all(programIds.slice(0, 2).map((programId) => loadProgramSessions(programId)));
  }

  setTimeout(() => {
    void loadVideos();
  }, 4000);
}
