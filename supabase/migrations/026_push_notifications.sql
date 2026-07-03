-- Push notifications: tokens, outbox, triggers, cron helpers

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null,
  platform text check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now(),
  unique (expo_push_token)
);

create index if not exists push_tokens_user_id_idx on public.push_tokens(user_id);

alter table public.push_tokens enable row level security;

drop policy if exists "push_tokens_own" on public.push_tokens;
create policy "push_tokens_own" on public.push_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.notification_preferences
  add column if not exists premium_prompts boolean not null default true,
  add column if not exists method_reminders boolean not null default true;

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  dedup_key text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

create unique index if not exists notification_outbox_dedup_idx
  on public.notification_outbox(dedup_key)
  where dedup_key is not null and sent_at is null;

create index if not exists notification_outbox_pending_idx
  on public.notification_outbox(scheduled_for)
  where sent_at is null;

alter table public.notification_outbox enable row level security;

-- Service role only (edge functions)
revoke all on public.notification_outbox from anon, authenticated;

-- ─── Helpers ───────────────────────────────────────────────────────

create or replace function public.is_premium_profile(p public.profiles)
returns boolean
language sql
immutable
as $$
  select p.subscription_status in ('active', 'trial')
    and (p.subscription_expires_at is null or p.subscription_expires_at > now());
$$;

create or replace function public.enqueue_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_dedup_key text default null,
  p_scheduled_for timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notification_outbox (user_id, type, title, body, data, dedup_key, scheduled_for)
  values (p_user_id, p_type, p_title, p_body, p_data, p_dedup_key, p_scheduled_for)
  on conflict (dedup_key) where dedup_key is not null and sent_at is null do nothing;
exception
  when unique_violation then null;
end;
$$;

-- Séance planifiée aujourd'hui → notification le matin même jour (8h UTC, ajuster via cron)
create or replace function public.trg_scheduled_session_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_send_at timestamptz;
begin
  if new.status <> 'planned' then
    return new;
  end if;

  if not exists (
    select 1 from public.notification_preferences np
    where np.user_id = new.user_id and np.session_reminders = true
  ) then
    return new;
  end if;

  select title into v_title from public.videos where id = new.video_id;

  v_send_at := (new.scheduled_date::timestamptz + interval '8 hours');
  if v_send_at < now() then
    v_send_at := now();
  end if;

  perform public.enqueue_notification(
    new.user_id,
    'scheduled_session',
    'Séance du jour',
    coalesce('Ta séance « ' || v_title || ' » est prévue aujourd''hui.', 'Ta séance est prévue aujourd''hui.'),
    jsonb_build_object('route', '/(tabs)/calendar', 'scheduled_session_id', new.id),
    'scheduled-session-' || new.id::text,
    v_send_at
  );

  return new;
end;
$$;

drop trigger if exists scheduled_session_notify on public.scheduled_sessions;
create trigger scheduled_session_notify
  after insert on public.scheduled_sessions
  for each row execute function public.trg_scheduled_session_notify();

-- Nouveau post communauté → utilisateurs opt-in (sauf auteur)
create or replace function public.trg_community_post_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notification_outbox (user_id, type, title, body, data, dedup_key, scheduled_for)
  select
    np.user_id,
    'community_post',
    'Communauté Amplitude',
    'Un nouveau post vient d''être publié.',
    jsonb_build_object('route', '/(tabs)/community', 'post_id', new.id),
    'community-post-' || new.id::text || '-' || np.user_id::text,
    now()
  from public.notification_preferences np
  where np.community_updates = true
    and np.user_id <> new.user_id;

  return new;
end;
$$;

drop trigger if exists community_post_notify on public.community_posts;
create trigger community_post_notify
  after insert on public.community_posts
  for each row execute function public.trg_community_post_notify();

-- Commentaire → auteur du post
create or replace function public.trg_community_comment_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post_author uuid;
begin
  select user_id into v_post_author from public.community_posts where id = new.post_id;
  if v_post_author is null or v_post_author = new.user_id then
    return new;
  end if;

  if not exists (
    select 1 from public.notification_preferences np
    where np.user_id = v_post_author and np.community_updates = true
  ) then
    return new;
  end if;

  perform public.enqueue_notification(
    v_post_author,
    'community_comment',
    'Nouveau commentaire',
    'Quelqu''un a commenté votre publication.',
    jsonb_build_object('route', '/(tabs)/community', 'post_id', new.post_id),
    'community-comment-' || new.id::text
  );

  return new;
end;
$$;

drop trigger if exists community_comment_notify on public.community_comments;
create trigger community_comment_notify
  after insert on public.community_comments
  for each row execute function public.trg_community_comment_notify();

-- Nouvelle méthode publiée → profils premium opt-in
create or replace function public.trg_method_published_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notification_outbox (user_id, type, title, body, data, dedup_key, scheduled_for)
    select
      p.id,
      'new_method',
      'Nouvelle méthode',
      '« ' || new.title || ' » est disponible.',
      jsonb_build_object('route', '/method/' || new.id, 'method_id', new.id),
      'new-method-' || new.id || '-' || p.id::text,
      now()
    from public.profiles p
    join public.notification_preferences np on np.user_id = p.id
    where np.program_updates = true
      and public.is_premium_profile(p);
  end if;
  return new;
end;
$$;

drop trigger if exists method_published_notify on public.methods;
create trigger method_published_notify
  after insert or update of status on public.methods
  for each row execute function public.trg_method_published_notify();

-- Nouveau programme ajouté → profils premium opt-in (status est sur methods, pas programs)
create or replace function public.trg_program_published_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.method_id is not null and not exists (
    select 1 from public.methods m
    where m.id = new.method_id and m.status = 'published'
  ) then
    return new;
  end if;

  insert into public.notification_outbox (user_id, type, title, body, data, dedup_key, scheduled_for)
  select
    p.id,
    'new_program',
    'Nouveau programme',
    '« ' || new.title || ' » vient d''être ajouté.',
    jsonb_build_object('route', '/program/' || new.id, 'program_id', new.id),
    'new-program-' || new.id || '-' || p.id::text,
    now()
  from public.profiles p
  join public.notification_preferences np on np.user_id = p.id
  where np.program_updates = true
    and public.is_premium_profile(p);

  return new;
end;
$$;

drop trigger if exists program_published_notify on public.programs;
create trigger program_published_notify
  after insert on public.programs
  for each row execute function public.trg_program_published_notify();

-- Rappels cron : méthode en cours + upsell premium (appelés par edge function deliver-notifications)
create or replace function public.enqueue_method_progress_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select p.id as user_id, pr.title as program_title
    from public.profiles p
    join public.notification_preferences np on np.user_id = p.id and np.method_reminders = true
    join public.programs pr on pr.id = p.current_program_id
    where p.current_program_id is not null
      and public.is_premium_profile(p)
      and not exists (
        select 1 from public.session_logs sl
        where sl.user_id = p.id
          and sl.completed_at > now() - interval '5 days'
      )
  loop
    perform public.enqueue_notification(
      r.user_id,
      'method_reminder',
      'Continue ta méthode',
      coalesce('Reprends « ' || r.program_title || ' » — la régularité fait la différence.', 'Reprends ta méthode — la régularité fait la différence.'),
      jsonb_build_object('route', '/(tabs)'),
      'method-reminder-' || r.user_id::text || '-' || to_char(now(), 'IYYY-IW')
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.enqueue_premium_upsell_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select p.id as user_id
    from public.profiles p
    join public.notification_preferences np on np.user_id = p.id and np.premium_prompts = true
    where p.subscription_status in ('none', 'expired')
      and (p.last_premium_prompt_at is null or p.last_premium_prompt_at < now() - interval '7 days')
  loop
    perform public.enqueue_notification(
      r.user_id,
      'premium_upsell',
      'Amplitude Premium',
      'Débloque toutes les méthodes, programmes et la communauté.',
      jsonb_build_object('route', '/subscription'),
      'premium-upsell-' || r.user_id::text || '-' || to_char(now(), 'IYYY-IW')
    );

    update public.profiles
    set last_premium_prompt_at = now(), updated_at = now()
    where id = r.user_id;

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
