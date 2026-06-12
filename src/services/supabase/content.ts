import { getSupabase } from '../../lib/supabase';
import { mapProgram, mapVideo, mapVideoExercise } from '../../lib/mappers';
import { getFallbackExercises } from '../../data/workoutExercises';
import { Program, Video, VideoExercise } from '../../types';
import { assertSupabaseConfigured } from '../../lib/config';

export const contentService = {
  async getPrograms(): Promise<Program[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('programs')
      .select('*')
      .order('sort_order');

    if (error) throw error;
    return (data ?? []).map(mapProgram);
  },

  async getProgramById(id: string): Promise<Program | undefined> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb.from('programs').select('*').eq('id', id).maybeSingle();
    if (error || !data) return undefined;
    return mapProgram(data);
  },

  async getVideos(): Promise<Video[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('videos')
      .select('*')
      .eq('status', 'published')
      .order('updated_at', { ascending: false });

    if (error) throw error;
    return (data ?? []).map(mapVideo);
  },

  async getVideosByProgram(programId: string): Promise<Video[]> {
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
  },

  async getVideosByIds(ids: string[]): Promise<Video[]> {
    assertSupabaseConfigured();
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (uniqueIds.length === 0) return [];

    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('videos')
      .select('*')
      .in('id', uniqueIds)
      .eq('status', 'published');

    if (error) throw error;
    const byId = new Map((data ?? []).map((row) => [row.id, mapVideo(row)]));
    return uniqueIds.map((id) => byId.get(id)).filter((video): video is Video => Boolean(video));
  },

  async getProgramSessions(programId: string): Promise<{ program: Program | undefined; videos: Video[] }> {
    const program = await this.getProgramById(programId);
    if (!program) return { program: undefined, videos: [] };

    const sessionIds = [
      ...program.signatureSessionIds,
      ...program.complementarySessionIds,
    ].filter(Boolean);

    if (sessionIds.length === 0) {
      const videos = await this.getVideosByProgram(programId);
      return { program, videos };
    }

    const videos = await this.getVideosByIds(sessionIds);
    return { program, videos };
  },

  async getVideoById(id: string): Promise<Video | undefined> {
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
  },

  async getExercisesByVideoId(videoId: string): Promise<VideoExercise[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data, error } = await sb
      .from('video_exercises')
      .select('*')
      .eq('video_id', videoId)
      .not('library_exercise_id', 'is', null)
      .order('sort_order');

    // Fallback local uniquement si la table n'existe pas encore (migration non appliquée)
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

    return (data ?? []).map(mapVideoExercise);
  },
};
