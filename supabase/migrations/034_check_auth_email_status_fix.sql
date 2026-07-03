-- Corrige les faux « compte introuvable » : cherche aussi via auth.users et profil lié par id.
create or replace function public.check_auth_email_status(p_email text)
returns text
language sql
security definer
set search_path = public, auth
stable
as $$
  with normalized as (
    select lower(trim(p_email)) as email
  ),
  auth_match as (
    select u.id
    from auth.users u
    cross join normalized n
    where lower(trim(u.email)) = n.email
    limit 1
  ),
  profile_by_email as (
    select p.id, p.password_set_at
    from public.profiles p
    cross join normalized n
    where lower(trim(coalesce(p.email, ''))) = n.email
    limit 1
  ),
  profile_by_auth as (
    select p.password_set_at
    from public.profiles p
    inner join auth_match a on a.id = p.id
    limit 1
  ),
  resolved as (
    select coalesce(
      (select password_set_at from profile_by_email),
      (select password_set_at from profile_by_auth)
    ) as password_set_at,
    exists (select 1 from profile_by_email) as has_profile_by_email,
    exists (select 1 from profile_by_auth) as has_profile_by_auth,
    exists (select 1 from auth_match) as has_auth_user
  )
  select case
    when (select email from normalized) is null
      or (select email from normalized) = ''
      or position('@' in (select email from normalized)) = 0 then 'not_found'
    when (select password_set_at from resolved) is not null then 'password_login'
    when (select has_profile_by_email or has_profile_by_auth or has_auth_user from resolved) then 'password_setup'
    else 'not_found'
  end;
$$;
