-- Colonne manquante en prod (migration 004 jamais appliquée via CLI)
-- Safe to run in SQL Editor

alter table public.profiles
  add column if not exists share_stats_community boolean not null default false;

comment on column public.profiles.share_stats_community is
  'Si true, les autres membres peuvent voir les mesures de progression sur le profil communauté.';

-- Permet aux autres utilisateurs authentifiés de lire les mesures partagées
drop policy if exists "measurements_read_shared" on public.progress_measurements;

create policy "measurements_read_shared"
on public.progress_measurements
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = progress_measurements.user_id
      and p.share_stats_community = true
  )
);
