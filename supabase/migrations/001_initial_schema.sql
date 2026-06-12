-- Amplitude — Schéma Supabase initial
-- Exécuter dans le SQL Editor Supabase ou via supabase db push

-- Extensions
create extension if not exists "uuid-ossp";

-- ─── PROGRAMMES & VIDÉOS ───────────────────────────────────────────

create table public.programs (
  id text primary key,
  title text not null,
  subtitle text,
  goal text not null,
  description text,
  duration_weeks int not null default 4,
  cover_image_url text,
  tagline text,
  signature_session_id text,
  complementary_session_ids text[] default '{}',
  is_premium boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.videos (
  id text primary key,
  program_id text not null references public.programs(id) on delete cascade,
  title text not null,
  description text,
  duration_seconds int not null default 0,
  thumbnail_url text,
  vimeo_video_id text not null,
  vimeo_hash text,
  type text not null check (type in ('signature', 'complementary')),
  week_number int not null default 1,
  order_in_week int not null default 1,
  status text not null default 'published'
    check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index videos_program_id_idx on public.videos(program_id);

-- ─── PROFILS (lié à auth.users) ────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  first_name text,
  last_name text,
  avatar_url text,
  subscription_status text not null default 'none'
    check (subscription_status in ('trial', 'active', 'expired', 'none')),
  subscription_expires_at timestamptz,
  current_program_id text references public.programs(id) on delete set null,
  onboarding_completed boolean not null default false,
  premium_prompt_count int not null default 0,
  last_premium_prompt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── ABONNEMENTS (sync IAP / RevenueCat) ───────────────────────────

create table public.subscriptions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id text not null default 'amplitude_premium_monthly',
  platform text check (platform in ('ios', 'android', 'web')),
  status text not null default 'active'
    check (status in ('active', 'cancelled', 'expired', 'grace_period')),
  price_monthly numeric(10, 2) not null default 39.00,
  currency text not null default 'EUR',
  revenuecat_customer_id text,
  store_transaction_id text,
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  unique(user_id, product_id)
);

create index subscriptions_user_id_idx on public.subscriptions(user_id);

-- ─── SÉANCES ───────────────────────────────────────────────────────

create table public.session_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id text not null references public.videos(id) on delete cascade,
  program_id text not null references public.programs(id) on delete cascade,
  completed_at timestamptz not null default now(),
  duration_seconds int not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create index session_logs_user_id_idx on public.session_logs(user_id);
create index session_logs_completed_at_idx on public.session_logs(completed_at);

-- ─── PROGRÈS / MESURES ─────────────────────────────────────────────

create table public.progress_measurements (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('split', 'pancake', 'backbend', 'hip', 'custom')),
  label text not null,
  value numeric(10, 2) not null,
  unit text not null check (unit in ('cm', 'deg')),
  photo_url text,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index progress_measurements_user_id_idx on public.progress_measurements(user_id);

-- ─── COMMUNAUTÉ ────────────────────────────────────────────────────

create table public.community_posts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  image_url text,
  program_title text,
  session_title text,
  created_at timestamptz not null default now()
);

create table public.community_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.community_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table public.community_comments (
  id uuid primary key default uuid_generate_v4(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- ─── PRÉFÉRENCES NOTIFICATIONS ──────────────────────────────────────

create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  session_reminders boolean not null default true,
  weekly_recap boolean not null default true,
  community_updates boolean not null default false,
  program_updates boolean not null default true,
  reminder_time text not null default '18:00',
  updated_at timestamptz not null default now()
);

-- ─── TRIGGER : profil auto à l'inscription ─────────────────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, first_name, last_name, subscription_status)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'first_name', ''),
    coalesce(new.raw_user_meta_data->>'last_name', ''),
    'none'
  );
  insert into public.notification_preferences (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ─── TRIGGER : updated_at profiles ─────────────────────────────────

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create trigger programs_updated_at
  before update on public.programs
  for each row execute procedure public.set_updated_at();

create trigger videos_updated_at
  before update on public.videos
  for each row execute procedure public.set_updated_at();

-- ─── RLS ───────────────────────────────────────────────────────────

alter table public.programs enable row level security;
alter table public.videos enable row level security;
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.session_logs enable row level security;
alter table public.progress_measurements enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_likes enable row level security;
alter table public.community_comments enable row level security;
alter table public.notification_preferences enable row level security;

-- Contenu public en lecture
create policy "programs_read" on public.programs for select using (true);
create policy "videos_read" on public.videos for select using (status = 'published');

-- Profils
create policy "profiles_read_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

-- Profils publics (nom pour communauté)
create policy "profiles_read_public" on public.profiles for select
  using (true);

-- Abonnements
create policy "subscriptions_read_own" on public.subscriptions for select using (auth.uid() = user_id);
create policy "subscriptions_insert_own" on public.subscriptions for insert with check (auth.uid() = user_id);
create policy "subscriptions_update_own" on public.subscriptions for update using (auth.uid() = user_id);

-- Séances
create policy "session_logs_own" on public.session_logs for all using (auth.uid() = user_id);

-- Mesures
create policy "measurements_own" on public.progress_measurements for all using (auth.uid() = user_id);

-- Communauté
create policy "posts_read" on public.community_posts for select using (true);
create policy "posts_insert" on public.community_posts for insert with check (auth.uid() = user_id);
create policy "posts_delete_own" on public.community_posts for delete using (auth.uid() = user_id);

create policy "likes_read" on public.community_likes for select using (true);
create policy "likes_manage_own" on public.community_likes for all using (auth.uid() = user_id);

create policy "comments_read" on public.community_comments for select using (true);
create policy "comments_insert" on public.community_comments for insert with check (auth.uid() = user_id);

-- Notifications prefs
create policy "notif_prefs_own" on public.notification_preferences for all using (auth.uid() = user_id);

-- ─── VUES COMMUNAUTÉ (avec auteur) ─────────────────────────────────

create or replace view public.community_posts_feed as
select
  p.id,
  p.user_id,
  pr.first_name || ' ' || left(coalesce(pr.last_name, ''), 1) || '.' as user_name,
  pr.avatar_url as user_avatar_url,
  p.content,
  p.image_url,
  p.program_title,
  p.session_title,
  p.created_at,
  (select count(*) from public.community_likes l where l.post_id = p.id) as likes,
  (select count(*) from public.community_comments c where c.post_id = p.id) as comments_count
from public.community_posts p
join public.profiles pr on pr.id = p.user_id
order by p.created_at desc;
