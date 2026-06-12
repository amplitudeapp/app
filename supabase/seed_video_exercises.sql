-- Exercices prescrits pour les trainings complémentaires
-- À exécuter dans Supabase → SQL Editor après la migration 005

insert into public.video_exercises (id, video_id, name, muscle_groups, sort_order, target_sets, target_reps) values
('ex-ge-comp-1-ischio', 'vid-ge-comp-1', 'Étirement ischio-jambiers actif', 'Ischios, Adducteurs', 1, 2, 8),
('ex-ge-comp-1-fente', 'vid-ge-comp-1', 'Fente dynamique amplitude', 'Quadriceps, Fessiers', 2, 2, 8),
('ex-ge-comp-2-pont', 'vid-ge-comp-2', 'Pont fessier unilatéral', 'Fessiers, Ischios', 1, 3, 10),
('ex-ge-comp-2-ouverture', 'vid-ge-comp-2', 'Ouverture hanches debout', 'Adducteurs, Hanches', 2, 2, 8),
('ex-pancake-comp-1-pancake', 'vid-pancake-comp-1', 'Pancake assisté', 'Ischios, Lombaires', 1, 2, 8),
('ex-pancake-comp-1-hip', 'vid-pancake-comp-1', 'Mobilité hanches 90/90', 'Hanches, Fessiers', 2, 2, 8)
on conflict (id) do update set
  name = excluded.name,
  muscle_groups = excluded.muscle_groups,
  sort_order = excluded.sort_order,
  target_sets = excluded.target_sets,
  target_reps = excluded.target_reps,
  updated_at = now();
