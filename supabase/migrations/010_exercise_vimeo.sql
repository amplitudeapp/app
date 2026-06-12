-- Vidéo démo Vimeo par exercice de la banque
alter table public.exercises
  add column if not exists vimeo_video_id text,
  add column if not exists vimeo_hash text;
