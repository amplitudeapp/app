-- Backfill profils pour utilisateurs auth existants sans ligne profiles
-- À exécuter une fois si des comptes ont été créés avant le trigger

insert into public.profiles (id, email, first_name, last_name, subscription_status)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data->>'first_name', ''),
  coalesce(u.raw_user_meta_data->>'last_name', ''),
  'none'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.notification_preferences (user_id)
select u.id
from auth.users u
where not exists (
  select 1 from public.notification_preferences n where n.user_id = u.id
)
on conflict (user_id) do nothing;
