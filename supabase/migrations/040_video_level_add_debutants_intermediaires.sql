-- Adds the « Débutants / intermédiaires » level: some courses genuinely span
-- both, and forcing a single one misfiles them.
alter table public.videos
  drop constraint if exists videos_level_check;

alter table public.videos
  add constraint videos_level_check check (
    level is null or level in (
      'grands-debutants',
      'debutants',
      'debutants-intermediaires',
      'debutants-confirmes',
      'intermediaires',
      'tous-niveaux'
    )
  );
