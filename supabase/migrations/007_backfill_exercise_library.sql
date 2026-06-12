-- Remplit la banque à partir des prescriptions existantes et relie les séances

insert into public.exercises (id, name, muscle_groups)
select distinct on (name)
  'ex-' || substr(md5(name), 1, 16),
  name,
  muscle_groups
from public.video_exercises
order by name, updated_at desc
on conflict (id) do update set
  muscle_groups = coalesce(excluded.muscle_groups, public.exercises.muscle_groups),
  updated_at = now();

update public.video_exercises ve
set library_exercise_id = e.id
from public.exercises e
where e.name = ve.name
  and ve.library_exercise_id is null;
