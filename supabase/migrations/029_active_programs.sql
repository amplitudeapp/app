-- Programmes en cours (plusieurs simultanés)

alter table public.profiles
  add column if not exists active_program_ids text[] not null default '{}'::text[];

update public.profiles
set active_program_ids = array[current_program_id]
where current_program_id is not null
  and (active_program_ids is null or active_program_ids = '{}'::text[]);
