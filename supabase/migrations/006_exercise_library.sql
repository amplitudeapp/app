-- Banque d'exercices (catalogue) + lien vers les prescriptions de séance

create table public.exercises (
  id text primary key,
  name text not null,
  muscle_groups text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index exercises_name_idx on public.exercises(name);

alter table public.video_exercises
  add column if not exists library_exercise_id text references public.exercises(id) on delete set null;

create index video_exercises_library_exercise_id_idx on public.video_exercises(library_exercise_id);

alter table public.exercises enable row level security;

create policy "exercises_read" on public.exercises
  for select using (true);

create trigger exercises_updated_at
  before update on public.exercises
  for each row execute procedure public.set_updated_at();
