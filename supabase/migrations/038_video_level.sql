-- Real level on a course, instead of hiding it in the title after a "|".
-- Nullable on purpose: courses with no level suffix keep no level until they
-- are set from the back-office. Only the five values below are accepted.
alter table public.videos
  add column if not exists level text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'videos_level_check'
  ) then
    alter table public.videos
      add constraint videos_level_check check (
        level is null or level in (
          'grands-debutants',
          'debutants',
          'debutants-confirmes',
          'intermediaires',
          'tous-niveaux'
        )
      );
  end if;
end $$;

-- ─── Backfill from the existing title suffixes ────────────────────────────
-- Matches the wording actually used in production, including the singular
-- "débutant confirmés" typo. Anything without a recognised suffix is left null.
update public.videos set level = 'grands-debutants'
  where level is null and title ilike '%|%grands débutants%';

update public.videos set level = 'debutants-confirmes'
  where level is null and (
    title ilike '%|%débutants confirmés%' or title ilike '%|%débutant confirmés%'
  );

update public.videos set level = 'debutants'
  where level is null and title ilike '%|%débutants et +%';

update public.videos set level = 'tous-niveaux'
  where level is null and title ilike '%|%tous niveaux%';

-- ─── Clean the titles ─────────────────────────────────────────────────────
-- Optional second step: drops the "| niveau" suffix now that the level is a
-- real field, so it is not displayed twice. Skip this block to keep the titles
-- as they are — the level column works either way.
update public.videos
  set title = btrim(split_part(title, '|', 1))
  where level is not null and title like '%|%';
