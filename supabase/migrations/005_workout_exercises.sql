-- Exercices prescrits (sync SaaS) + logs de séries utilisateur

create table public.video_exercises (
  id text primary key,
  video_id text not null references public.videos(id) on delete cascade,
  name text not null,
  muscle_groups text,
  sort_order int not null default 0,
  target_sets int not null default 1 check (target_sets >= 1),
  target_reps int not null default 8 check (target_reps >= 1),
  thumbnail_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index video_exercises_video_id_idx on public.video_exercises(video_id);

create table public.workout_set_logs (
  id uuid primary key default uuid_generate_v4(),
  session_log_id uuid not null references public.session_logs(id) on delete cascade,
  exercise_id text not null references public.video_exercises(id) on delete cascade,
  set_number int not null check (set_number >= 1),
  target_reps int,
  reps int,
  weight_kg numeric(10, 2),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_log_id, exercise_id, set_number)
);

create index workout_set_logs_session_log_id_idx on public.workout_set_logs(session_log_id);

alter table public.video_exercises enable row level security;
alter table public.workout_set_logs enable row level security;

-- Prescription : lecture publique (contenu publié)
create policy "video_exercises_read" on public.video_exercises
  for select using (
    exists (
      select 1 from public.videos v
      where v.id = video_id and v.status = 'published'
    )
  );

-- Logs : propriétaire de la séance uniquement
create policy "workout_set_logs_own" on public.workout_set_logs
  for all using (
    exists (
      select 1 from public.session_logs sl
      where sl.id = session_log_id and sl.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.session_logs sl
      where sl.id = session_log_id and sl.user_id = auth.uid()
    )
  );

create trigger video_exercises_updated_at
  before update on public.video_exercises
  for each row execute procedure public.set_updated_at();
