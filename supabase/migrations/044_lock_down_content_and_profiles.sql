-- Paid content and member data were readable with the public anon key, and any
-- member could set her own subscription_status to 'active'.
-- Rollback: supabase/rollbacks/044_lock_down_content_and_profiles.down.sql

-- ─── Content access rule (same as isPremiumActive on the client) ─────

create or replace function public.has_content_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.subscription_status in ('active', 'trial')
      and (p.subscription_expires_at is null or p.subscription_expires_at > now())
  );
$$;

revoke all on function public.has_content_access() from public, anon;
grant execute on function public.has_content_access() to authenticated, service_role;

-- ─── Videos and exercises: subscribers only ──────────────────────────
-- video_exercises follows, its policy reads through videos.

drop policy if exists "videos_read" on public.videos;
create policy "videos_read" on public.videos
  for select to authenticated
  using (status = 'published' and public.has_content_access());

drop policy if exists "exercises_read" on public.exercises;
create policy "exercises_read" on public.exercises
  for select to authenticated
  using (public.has_content_access());

-- ─── Profiles: no longer readable without an account ────────────────
-- Logged-in members still need other members' names for the community feed.

drop policy if exists "profiles_read_public" on public.profiles;
create policy "profiles_read_public" on public.profiles
  for select to authenticated
  using (true);

-- ─── Community: members only ─────────────────────────────────────────

drop policy if exists "posts_read" on public.community_posts;
create policy "posts_read" on public.community_posts
  for select to authenticated using (true);

drop policy if exists "likes_read" on public.community_likes;
create policy "likes_read" on public.community_likes
  for select to authenticated using (true);

drop policy if exists "comments_read" on public.community_comments;
create policy "comments_read" on public.community_comments
  for select to authenticated using (true);

-- The feed view runs as its owner and skips RLS, so close it by grant.
revoke all on public.community_posts_feed from anon;

-- ─── Stripe catalogue ───────────────────────────────────────────────
-- Promo codes are only read by the backend: listing them exposed GRATUIT100.

drop policy if exists "stripe_products_read" on public.stripe_products;
create policy "stripe_products_read" on public.stripe_products
  for select to authenticated using (true);

drop policy if exists "stripe_promo_codes_read" on public.stripe_promo_codes;

-- ─── Billing columns are written by the backend only ────────────────
-- Old values are kept instead of rejecting the update, so an app version that
-- still sends these fields can keep saving the rest of the profile.

-- password_set_at can be recorded once (the app does it after a password change)
-- but never cleared or moved: clearing it would reopen setup_initial_password.
-- Allow-list of backend roles, so any other role is protected by default.

create or replace function public.protect_profile_billing_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    new.subscription_status := old.subscription_status;
    new.subscription_expires_at := old.subscription_expires_at;
    new.subscription_plan := old.subscription_plan;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.password_set_at := coalesce(old.password_set_at, new.password_set_at);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_billing on public.profiles;
create trigger profiles_protect_billing
  before update on public.profiles
  for each row execute procedure public.protect_profile_billing_columns();

-- ─── Backend-only functions ─────────────────────────────────────────
-- Granted to PUBLIC by default, so anyone could queue push notifications to any
-- member or turn an email into a user id. Callers are the service role and the
-- notification triggers, which run with owner rights.

revoke execute on function public.enqueue_notification(uuid, text, text, text, jsonb, text, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.enqueue_premium_upsell_reminders() from public, anon, authenticated;
revoke execute on function public.enqueue_method_progress_reminders() from public, anon, authenticated;
revoke execute on function public.get_auth_user_id_by_email(text) from public, anon, authenticated;
