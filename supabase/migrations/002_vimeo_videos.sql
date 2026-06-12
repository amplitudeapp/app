-- Migration Vimeo — remplace stream_url par vimeo_video_id
-- À exécuter si 001_initial_schema.sql a déjà été appliqué avec stream_url

alter table public.programs
  add column if not exists updated_at timestamptz not null default now();

alter table public.videos add column if not exists vimeo_video_id text;
alter table public.videos add column if not exists vimeo_hash text;
alter table public.videos add column if not exists status text default 'published';
alter table public.videos add column if not exists published_at timestamptz;
alter table public.videos add column if not exists updated_at timestamptz default now();

-- Migrer depuis stream_url si présent
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'videos' and column_name = 'stream_url'
  ) then
    update public.videos
    set vimeo_video_id = coalesce(vimeo_video_id, '76979871')
    where vimeo_video_id is null;

    alter table public.videos drop column stream_url;
  end if;
end $$;

update public.videos
set vimeo_video_id = '76979871'
where vimeo_video_id is null;

update public.videos
set status = 'published'
where status is null;

alter table public.videos alter column vimeo_video_id set not null;
alter table public.videos alter column status set not null;
alter table public.videos alter column updated_at set not null;

alter table public.videos drop constraint if exists videos_status_check;
alter table public.videos add constraint videos_status_check
  check (status in ('draft', 'published', 'archived'));

-- Trigger updated_at (contenu sync SaaS → app)
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists programs_set_updated_at on public.programs;
create trigger programs_set_updated_at
  before update on public.programs
  for each row execute function public.set_updated_at();

drop trigger if exists videos_updated_at on public.videos;
create trigger videos_updated_at
  before update on public.videos
  for each row execute function public.set_updated_at();

drop policy if exists "videos_read" on public.videos;
create policy "videos_read" on public.videos for select using (status = 'published');
