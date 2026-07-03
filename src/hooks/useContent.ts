import { useEffect, useState, useSyncExternalStore } from 'react';
import { contentService } from '../services/supabase/content';
import {
  getMethodsSnapshot,
  getProgramSnapshot,
  getProgramsByMethodSnapshot,
  getVideosSnapshot,
  loadMethods,
  loadProgramSessions,
  loadProgramsByMethod,
  loadVideos,
  refreshMethods,
  refreshProgramsByMethod,
  subscribeMethods,
  subscribeProgram,
  subscribeProgramsByMethod,
  subscribeVideos,
} from '../lib/contentStore';
import { Method, Program, Video } from '../types';

const noopSubscribe = (_listener: () => void) => () => {};

export function useMethods() {
  const snapshot = useSyncExternalStore(subscribeMethods, getMethodsSnapshot, getMethodsSnapshot);

  useEffect(() => {
    void loadMethods();
  }, []);

  return { methods: snapshot.data, loading: snapshot.loading };
}

export function useMethod(id: string) {
  const methodsSnapshot = useSyncExternalStore(subscribeMethods, getMethodsSnapshot, getMethodsSnapshot);
  const cached = methodsSnapshot.data.find((method) => method.id === id);
  const [method, setMethod] = useState<Method | undefined>(cached);
  const [loading, setLoading] = useState(Boolean(id) && !cached);

  useEffect(() => {
    if (!id) {
      setMethod(undefined);
      setLoading(false);
      return;
    }

    const fromList = methodsSnapshot.data.find((item) => item.id === id);
    if (fromList) {
      setMethod(fromList);
      setLoading(false);
    }

    let cancelled = false;
    if (!fromList) setLoading(true);
    contentService
      .getMethodById(id)
      .then((result) => {
        if (!cancelled) setMethod(result);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, methodsSnapshot.data]);

  return { method, loading };
}

export function useProgramsByMethod(methodId: string) {
  const snapshot = useSyncExternalStore(
    (listener) => (methodId ? subscribeProgramsByMethod(methodId, listener) : noopSubscribe(listener)),
    () => getProgramsByMethodSnapshot(methodId),
    () => getProgramsByMethodSnapshot(methodId)
  );

  useEffect(() => {
    if (!methodId) return;
    void loadProgramsByMethod(methodId);
  }, [methodId]);

  return { programs: snapshot.data, loading: snapshot.loading };
}

/** @deprecated Utiliser useMethods + useProgramsByMethod */
export function usePrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    contentService.getPrograms().then(setPrograms).finally(() => setLoading(false));
  }, []);

  return { programs, loading };
}

export function useProgram(id: string) {
  const snapshot = useSyncExternalStore(
    (listener) => (id ? subscribeProgram(id, listener) : noopSubscribe(listener)),
    () => getProgramSnapshot(id),
    () => getProgramSnapshot(id)
  );

  useEffect(() => {
    if (!id) return;
    void loadProgramSessions(id);
  }, [id]);

  return {
    program: snapshot.data.program,
    videos: snapshot.data.videos,
    loading: snapshot.loading,
  };
}

export function useVideos() {
  const snapshot = useSyncExternalStore(subscribeVideos, getVideosSnapshot, getVideosSnapshot);

  useEffect(() => {
    void loadVideos();
  }, []);

  return { videos: snapshot.data, loading: snapshot.loading };
}

export function useVideo(id: string) {
  const [video, setVideo] = useState<Video | undefined>();
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) {
      setVideo(undefined);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    contentService
      .getVideoById(id)
      .then((result) => {
        if (!cancelled) setVideo(result);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return { video, loading };
}

/** Résout les titres vidéo par id sans charger toute la bibliothèque. */
export function useVideoTitleMap(videoIds: string[]) {
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const key = [...new Set(videoIds.filter(Boolean))].sort().join(',');

  useEffect(() => {
    const uniqueIds = key ? key.split(',') : [];
    if (uniqueIds.length === 0) {
      setTitles(new Map());
      return;
    }

    let cancelled = false;
    contentService.getVideosByIds(uniqueIds, { includeUnpublished: true }).then((videos) => {
      if (cancelled) return;
      setTitles(new Map(videos.map((video) => [video.id, video.title])));
    });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return titles;
}
