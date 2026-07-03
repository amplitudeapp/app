import { getSupabase } from '../../lib/supabase';
import { cachedFetch } from '../../lib/contentCache';
import { mapMethod, mapProgram, mapVideo, mapVideoExercise } from '../../lib/mappers';
import { sortBySortOrder } from '../../lib/sortOrder';
import { getFallbackExercises } from '../../data/workoutExercises';
import { Method, Program, Video, VideoExercise } from '../../types';
import { assertSupabaseConfigured } from '../../lib/config';

export const contentService = {
  async getMethods(): Promise<Method[]> {
    return cachedFetch('methods', async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('methods')
        .select('*')
        .eq('status', 'published')
        .order('sort_order', { ascending: true })
        .order('title', { ascending: true });

      if (error) throw error;
      return sortBySortOrder((data ?? []).map(mapMethod));
    });
  },

  async getMethodById(id: string): Promise<Method | undefined> {
    if (!id) return undefined;
    return cachedFetch(`method:${id}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('methods')
        .select('*')
        .eq('id', id)
        .eq('status', 'published')
        .maybeSingle();

      if (error || !data) return undefined;
      return mapMethod(data);
    });
  },

  async getProgramsByMethod(methodId: string): Promise<Program[]> {
    if (!methodId) return [];
    return cachedFetch(`programs:${methodId}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;

      const { data: method } = await sb
        .from('methods')
        .select('id')
        .eq('id', methodId)
        .eq('status', 'published')
        .maybeSingle();

      if (!method) return [];

      const { data, error } = await sb
        .from('programs')
        .select('*, methods(*)')
        .eq('method_id', methodId)
        .order('sort_order', { ascending: true })
        .order('title', { ascending: true });

      if (error) throw error;
      return sortBySortOrder((data ?? []).map(mapProgram));
    });
  },

  /** @deprecated Utiliser getMethods — conservé pour compatibilité temporaire */
  async getPrograms(): Promise<Program[]> {
    const methods = await this.getMethods();
    const all: Program[] = [];
    for (const method of methods) {
      const programs = await this.getProgramsByMethod(method.id);
      all.push(...programs);
    }
    return all;
  },

  async getProgramById(id: string): Promise<Program | undefined> {
    if (!id) return undefined;
    return cachedFetch(`program:${id}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('programs')
        .select('*, methods(*)')
        .eq('id', id)
        .maybeSingle();

      if (error || !data) return undefined;
      const method = Array.isArray(data.methods) ? data.methods[0] : data.methods;
      if (method?.status && method.status !== 'published') return undefined;
      return mapProgram(data);
    });
  },

  async getVideos(): Promise<Video[]> {
    return cachedFetch('videos:all', async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('videos')
        .select('*')
        .eq('status', 'published')
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return (data ?? []).map(mapVideo);
    });
  },

  async getVideosByProgram(programId: string): Promise<Video[]> {
    if (!programId) return [];
    return cachedFetch(`videos:program:${programId}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('videos')
        .select('*')
        .eq('program_id', programId)
        .eq('status', 'published')
        .order('order_in_week');

      if (error) throw error;
      return (data ?? []).map(mapVideo);
    });
  },

  async getVideosByIds(ids: string[], options?: { includeUnpublished?: boolean }): Promise<Video[]> {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (uniqueIds.length === 0) return [];

    const cacheKey = `videos:ids:${options?.includeUnpublished ? 'all' : 'pub'}:${uniqueIds.sort().join(',')}`;
    return cachedFetch(cacheKey, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      let query = sb.from('videos').select('*').in('id', uniqueIds);
      if (!options?.includeUnpublished) {
        query = query.eq('status', 'published');
      }

      const { data, error } = await query;
      if (error) throw error;
      const byId = new Map((data ?? []).map((row) => [row.id, mapVideo(row)]));
      return uniqueIds.map((id) => byId.get(id)).filter((video): video is Video => Boolean(video));
    });
  },

  async getProgramSessions(programId: string): Promise<{ program: Program | undefined; videos: Video[] }> {
    if (!programId) return { program: undefined, videos: [] };
    return cachedFetch(`program-sessions:${programId}`, async () => {
      const program = await this.getProgramById(programId);
      if (!program) return { program: undefined, videos: [] };

      const sessionIds = [
        ...program.signatureSessionIds,
        ...program.mobilitySessionIds,
        ...program.complementarySessionIds,
      ].filter(Boolean);

      if (sessionIds.length === 0) {
        const videos = await this.getVideosByProgram(programId);
        return { program, videos };
      }

      const videos = await this.getVideosByIds(sessionIds);
      return { program, videos };
    });
  },

  async getVideoById(id: string): Promise<Video | undefined> {
    if (!id) return undefined;
    return cachedFetch(`video:${id}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;
      const { data, error } = await sb
        .from('videos')
        .select('*')
        .eq('id', id)
        .eq('status', 'published')
        .maybeSingle();

      if (error || !data) return undefined;
      return mapVideo(data);
    });
  },

  async getExercisesByVideoId(videoId: string): Promise<VideoExercise[]> {
    if (!videoId) return [];
    return cachedFetch(`exercises:${videoId}`, async () => {
      assertSupabaseConfigured();
      const sb = getSupabase()!;

      const { data, error } = await sb
        .from('video_exercises')
        .select(
          '*, exercises!video_exercises_library_exercise_id_fkey (vimeo_video_id, vimeo_hash, description)'
        )
        .eq('video_id', videoId)
        .order('sort_order');

      if (error) {
        const missingTable =
          error.code === '42P01' ||
          error.message?.includes('video_exercises') ||
          error.code === 'PGRST205';
        if (missingTable) {
          return getFallbackExercises(videoId);
        }
        throw error;
      }

      const rows = data ?? [];
      const missingLibraryIds = [
        ...new Set(
          rows
            .filter((row) => !row.exercises && row.library_exercise_id)
            .map((row) => row.library_exercise_id as string)
        ),
      ];

      if (missingLibraryIds.length === 0) {
        return rows.map(mapVideoExercise);
      }

      const { data: libraryRows } = await sb
        .from('exercises')
        .select('id, vimeo_video_id, vimeo_hash, description')
        .in('id', missingLibraryIds);

      const libraryById = new Map((libraryRows ?? []).map((row) => [row.id, row]));

      return rows.map((row) =>
        mapVideoExercise({
          ...row,
          exercises: row.exercises ?? libraryById.get(row.library_exercise_id ?? '') ?? null,
        })
      );
    });
  },
};
