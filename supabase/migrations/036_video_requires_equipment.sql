-- Matériel requis pour une séance / training (badge app + switch SaaS)
alter table public.videos
  add column if not exists requires_equipment boolean not null default false;
