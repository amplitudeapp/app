-- Restores the policies as they were before 044. Reopens the leaks: use only
-- if 044 breaks the app in production, then fix forward.

drop trigger if exists profiles_protect_billing on public.profiles;
drop function if exists public.protect_profile_billing_columns();

drop policy if exists "stripe_promo_codes_read" on public.stripe_promo_codes;
create policy "stripe_promo_codes_read" on public.stripe_promo_codes for select using (true);

drop policy if exists "stripe_products_read" on public.stripe_products;
create policy "stripe_products_read" on public.stripe_products for select using (true);

grant select on public.community_posts_feed to anon;

drop policy if exists "comments_read" on public.community_comments;
create policy "comments_read" on public.community_comments for select using (true);

drop policy if exists "likes_read" on public.community_likes;
create policy "likes_read" on public.community_likes for select using (true);

drop policy if exists "posts_read" on public.community_posts;
create policy "posts_read" on public.community_posts for select using (true);

drop policy if exists "profiles_read_public" on public.profiles;
create policy "profiles_read_public" on public.profiles for select using (true);

drop policy if exists "exercises_read" on public.exercises;
create policy "exercises_read" on public.exercises for select using (true);

drop policy if exists "videos_read" on public.videos;
create policy "videos_read" on public.videos for select using (status = 'published');

drop function if exists public.has_content_access();

grant execute on function public.enqueue_notification(uuid, text, text, text, jsonb, text, timestamptz)
  to public, anon, authenticated;
grant execute on function public.enqueue_premium_upsell_reminders() to public, anon, authenticated;
grant execute on function public.enqueue_method_progress_reminders() to public, anon, authenticated;
grant execute on function public.get_auth_user_id_by_email(text) to anon, authenticated;
