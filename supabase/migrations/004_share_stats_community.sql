-- Partage des stats (mesures) sur la communauté

alter table public.profiles
  add column if not exists share_stats_community boolean not null default false;

comment on column public.profiles.share_stats_community is
  'Si true, les autres membres peuvent voir les mesures de progression.';

-- Lecture des mesures des profils qui ont activé le partage
create policy "measurements_read_shared" on public.progress_measurements
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = progress_measurements.user_id
        and p.share_stats_community = true
    )
  );

-- Column order changes, so the view must be recreated rather than replaced.
drop view if exists public.community_posts_feed;
create view public.community_posts_feed as
select
  p.id,
  p.user_id,
  trim(coalesce(pr.first_name, '')) as user_name,
  pr.avatar_url as user_avatar_url,
  coalesce(pr.share_stats_community, false) as share_stats_community,
  p.content,
  p.image_url,
  p.program_title,
  p.session_title,
  p.created_at,
  (select count(*)::int from public.community_likes l where l.post_id = p.id) as likes,
  (select count(*)::int from public.community_comments c where c.post_id = p.id) as comments_count
from public.community_posts p
join public.profiles pr on pr.id = p.user_id
order by p.created_at desc;
