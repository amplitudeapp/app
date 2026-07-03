-- Séances planifiées par l'utilisateur (calendrier libre, hors méthode active)
create table if not exists public.scheduled_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id text not null references public.videos(id) on delete cascade,
  program_id text references public.programs(id) on delete set null,
  scheduled_date date not null,
  status text not null default 'planned'
    check (status in ('planned', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scheduled_sessions_user_date_idx
  on public.scheduled_sessions (user_id, scheduled_date);

alter table public.scheduled_sessions enable row level security;

drop policy if exists "scheduled_sessions_own" on public.scheduled_sessions;
create policy "scheduled_sessions_own" on public.scheduled_sessions
  for all using (auth.uid() = user_id);

drop trigger if exists scheduled_sessions_updated_at on public.scheduled_sessions;
create trigger scheduled_sessions_updated_at
  before update on public.scheduled_sessions
  for each row execute function public.set_updated_at();

-- Permet d'enregistrer une séance sans programme actif
alter table public.session_logs
  alter column program_id drop not null;
