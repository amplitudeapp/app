-- Each course carries its own suggested duration: it is the "/4" of
-- "Semaine 2/4". It belongs to the course, not to the section — two courses in
-- the same library can legitimately be built over 4 and 6 weeks.
--
-- Nullable on purpose: until a course has been given a duration the app shows
-- no progression at all, rather than a fabricated "Semaine 1/0".
alter table public.videos
  add column if not exists recommended_weeks int;

alter table public.videos
  drop constraint if exists videos_recommended_weeks_check;

alter table public.videos
  add constraint videos_recommended_weeks_check check (
    recommended_weeks is null or (recommended_weeks >= 1 and recommended_weeks <= 52)
  );
