-- Vérification email login : RPC directe (évite le cold start des Edge Functions).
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
  profile as (
    select p.password_set_at
    from public.profiles p
    cross join normalized n
    where lower(p.email) = n.email
    limit 1
  )
  select case
    when (select email from normalized) is null
      or (select email from normalized) = ''
      or position('@' in (select email from normalized)) = 0 then 'not_found'
    when exists (select 1 from profile where password_set_at is not null) then 'password_login'
    when exists (select 1 from profile) then 'password_setup'
    when exists (
      select 1
      from auth.users u
      cross join normalized n
      where lower(u.email) = n.email
    ) then 'password_setup'
    else 'not_found'
  end;
$$;

revoke all on function public.check_auth_email_status(text) from public;
grant execute on function public.check_auth_email_status(text) to anon, authenticated, service_role;
