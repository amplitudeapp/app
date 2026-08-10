-- Relie une publication à la mesure dont sa photo est issue.
--
-- Sans ce lien, supprimer une mesure ne peut pas proposer de retirer aussi la
-- publication : la copie partagée reçoit un nom neuf au moment du partage, donc
-- rien ne rattache les deux.
--
-- ON DELETE SET NULL, jamais CASCADE : quand un membre choisit de ne supprimer
-- que sa mesure, sa publication doit survivre — avec ses commentaires et ses
-- likes. Le lien disparaît, le contenu reste.
alter table public.community_posts
  add column if not exists measurement_id uuid
  references public.progress_measurements(id) on delete set null;

create index if not exists community_posts_measurement_id_idx
  on public.community_posts(measurement_id);
