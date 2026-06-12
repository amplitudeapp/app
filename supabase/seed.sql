-- Seed Amplitude — contenu programmes & vidéos (Vimeo)
-- À exécuter après 001_initial_schema.sql (+ 002 si migration depuis stream_url)
-- Les vimeo_video_id sont des placeholders publics — remplacés via le SaaS admin.

insert into public.programs (id, title, subtitle, goal, description, duration_weeks, cover_image_url, tagline, signature_session_id, complementary_session_ids, is_premium, sort_order) values
('prog-grand-ecart', 'Grand Écart', 'Méthode signature — 4 semaines', 'grand-ecart',
 'Une progression structurée vers le grand écart frontal. Cours guidé premium + trainings complémentaires silencieux. 3 séances max par semaine.',
 4, 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=800&q=80',
 'La répétition crée la progression.', 'vid-ge-signature', array['vid-ge-comp-1','vid-ge-comp-2'], true, 1),
('prog-pancake', 'Pancake', 'Méthode signature — 4 semaines', 'pancake',
 'Développez votre pancake avec une approche fitness : contrôle musculaire, amplitude progressive, répétitions intelligentes.',
 4, 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800&q=80',
 'Moins d''entraînement. Plus de résultats.', 'vid-pancake-signature', array['vid-pancake-comp-1','vid-pancake-comp-2'], true, 2),
('prog-backbend', 'Backbend', 'Méthode signature — 4 semaines', 'backbend',
 'Maîtrisez les backbends avec précision : placements, respiration, progression nerveuse.',
 4, 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800&q=80',
 'La qualité du mouvement avant la quantité.', 'vid-backbend-signature', array['vid-backbend-comp-1','vid-backbend-comp-2'], true, 3),
('prog-hip-mobility', 'Mobilité Hanches', 'Méthode signature — 4 semaines', 'hip-mobility',
 'Libérez vos hanches pour le squat, le deadlift et la vie quotidienne.',
 4, 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=800&q=80',
 'Souplesse compatible avec une vie normale.', 'vid-hip-signature', array['vid-hip-comp-1','vid-hip-comp-2'], true, 4),
('prog-active-flex', 'Souplesse Active', 'Méthode signature — 4 semaines', 'active-flexibility',
 'Développez une souplesse utilisable en mouvement. Force + amplitude = performance durable.',
 4, 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=800&q=80',
 'Une approche fitness de la souplesse.', 'vid-active-signature', array['vid-active-comp-1','vid-active-comp-2'], true, 5),
('prog-recovery', 'Recovery Mobilité', 'Méthode signature — 4 semaines', 'recovery',
 'Récupération active et mobilité fonctionnelle. Idéal entre vos cycles de musculation.',
 4, 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=80',
 'Performance durable.', 'vid-recovery-signature', array['vid-recovery-comp-1','vid-recovery-comp-2'], false, 6)
on conflict (id) do nothing;

insert into public.videos (id, program_id, title, description, duration_seconds, thumbnail_url, vimeo_video_id, type, week_number, order_in_week, status, published_at) values
('vid-ge-signature', 'prog-grand-ecart', 'Cours Signature — Grand Écart', 'Séance guidée premium. Coaching précis, respiration, placements et alignement.', 1500, 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-ge-comp-1', 'prog-grand-ecart', 'Training A — Ischios & Adducteurs', 'Entraînement silencieux. Timer, séries, répétitions.', 900, 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-ge-comp-2', 'prog-grand-ecart', 'Training B — Amplitude Active', 'Renforcement actif pour approfondir le travail du cours principal.', 720, 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now()),
('vid-pancake-signature', 'prog-pancake', 'Cours Signature — Pancake', '25 minutes de coaching immersif pour poser les fondations du pancake.', 1500, 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-pancake-comp-1', 'prog-pancake', 'Training A — Hanches & Ischios', '10 minutes. Format fitness silencieux.', 600, 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-pancake-comp-2', 'prog-pancake', 'Training B — Contrôle & Amplitude', '15 minutes de travail ciblé.', 900, 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now()),
('vid-backbend-signature', 'prog-backbend', 'Cours Signature — Backbend', 'Coaching immersif backbend.', 1500, 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-backbend-comp-1', 'prog-backbend', 'Training A — Colonne & Core', 'Travail silencieux ciblé.', 720, 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-backbend-comp-2', 'prog-backbend', 'Training B — Extension', 'Renforcement actif.', 900, 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now()),
('vid-hip-signature', 'prog-hip-mobility', 'Cours Signature — Mobilité Hanches', 'Séance guidée hanches.', 1500, 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-hip-comp-1', 'prog-hip-mobility', 'Training A — Ouverture', 'Format silencieux.', 600, 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-hip-comp-2', 'prog-hip-mobility', 'Training B — Stabilité', 'Renforcement hanches.', 720, 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now()),
('vid-active-signature', 'prog-active-flex', 'Cours Signature — Souplesse Active', 'Coaching souplesse active.', 1500, 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-active-comp-1', 'prog-active-flex', 'Training A — Contrôle', 'Silencieux.', 600, 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-active-comp-2', 'prog-active-flex', 'Training B — Amplitude', 'Travail ciblé.', 720, 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now()),
('vid-recovery-signature', 'prog-recovery', 'Cours Signature — Recovery', 'Récupération active.', 1200, 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600&q=80', '76979871', 'signature', 1, 1, 'published', now()),
('vid-recovery-comp-1', 'prog-recovery', 'Training A — Mobilité douce', 'Silencieux.', 600, 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600&q=80', '22439234', 'complementary', 1, 2, 'published', now()),
('vid-recovery-comp-2', 'prog-recovery', 'Training B — Relâchement', 'Travail ciblé.', 720, 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600&q=80', '90509568', 'complementary', 1, 3, 'published', now())
on conflict (id) do update set
  vimeo_video_id = excluded.vimeo_video_id,
  title = excluded.title,
  description = excluded.description,
  duration_seconds = excluded.duration_seconds,
  thumbnail_url = excluded.thumbnail_url,
  status = excluded.status,
  updated_at = now();

-- Exercices prescrits (trainings complémentaires — sync SaaS)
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
