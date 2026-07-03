-- Une seule session active par compte (anti-partage de mot de passe)
alter table public.profiles
  add column if not exists active_device_id text,
  add column if not exists active_device_at timestamptz,
  add column if not exists active_device_name text;

create index if not exists profiles_active_device_id_idx
  on public.profiles(active_device_id)
  where active_device_id is not null;
