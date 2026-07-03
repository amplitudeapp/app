-- Suivi des comptes créés via Stripe sans mot de passe initial.
alter table public.profiles
  add column if not exists password_set_at timestamptz;

-- Comptes existants (inscription app) : considérés comme ayant déjà un mot de passe.
update public.profiles
set password_set_at = coalesce(created_at, now())
where password_set_at is null;

create index if not exists profiles_email_lower_idx on public.profiles (lower(email));

create or replace function public.get_auth_user_id_by_email(p_email text)
returns uuid
language sql
security definer
set search_path = public, auth
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function public.get_auth_user_id_by_email(text) from public;
grant execute on function public.get_auth_user_id_by_email(text) to service_role;
