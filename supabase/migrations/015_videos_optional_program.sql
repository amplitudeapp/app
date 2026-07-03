-- Séances = catalogue indépendant ; les méthodes les référencent via leurs listes de sessions.
alter table public.videos
  alter column program_id drop not null;

alter table public.videos
  drop constraint if exists videos_program_id_fkey;

alter table public.videos
  add constraint videos_program_id_fkey
  foreign key (program_id) references public.programs (id) on delete set null;
