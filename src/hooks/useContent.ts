import { useEffect, useState } from 'react';
import { contentService } from '../services/supabase/content';
import { Program, Video } from '../types';

export function usePrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    contentService.getPrograms().then(setPrograms).finally(() => setLoading(false));
  }, []);

  return { programs, loading };
}

export function useProgram(id: string) {
  const [program, setProgram] = useState<Program | undefined>();
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) {
      setProgram(undefined);
      setVideos([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    contentService.getProgramSessions(id).then(({ program: p, videos: v }) => {
      setProgram(p);
      setVideos(v);
    }).finally(() => setLoading(false));
  }, [id]);

  return { program, videos, loading };
}

export function useVideos() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    contentService.getVideos().then(setVideos).finally(() => setLoading(false));
  }, []);

  return { videos, loading };
}
