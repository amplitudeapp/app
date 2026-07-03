-- Description d'exercice (visible dans l'app pendant le training)

alter table public.exercises
  add column if not exists description text;
