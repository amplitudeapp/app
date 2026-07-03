-- Mobilité / Échauffement : séance vidéo seule (comme signature)

alter table public.videos drop constraint if exists videos_type_check;

alter table public.videos
  add constraint videos_type_check
  check (type in ('signature', 'complementary', 'mobility'));

alter table public.programs
  add column if not exists mobility_session_ids text[] default '{}';
