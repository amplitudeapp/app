-- Définition du mot de passe initial : RPC directe (évite le cold start des Edge Functions).
create extension if not exists pgcrypto with schema extensions;

create or replace function public.setup_initial_password(p_email text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  normalized text := lower(trim(p_email));
  user_id uuid;
  pwd_set_at timestamptz;
  min_len constant int := 6;
begin
  if normalized is null or normalized = '' or position('@' in normalized) = 0 then
    return json_build_object('error', 'Invalid email');
  end if;

  if p_password is null or length(p_password) < min_len then
    return json_build_object('error', 'Password too short');
  end if;

  select p.id, p.password_set_at
  into user_id, pwd_set_at
  from public.profiles p
  where lower(p.email) = normalized
  limit 1;

  if user_id is null then
    select u.id
    into user_id
    from auth.users u
    where lower(u.email) = normalized
    limit 1;

    if user_id is null then
      return json_build_object('error', 'Account not found');
    end if;

    insert into public.profiles (id, email, subscription_status, updated_at)
    values (user_id, normalized, 'none', now())
    on conflict (id) do nothing;

    pwd_set_at := null;
  end if;

  if pwd_set_at is not null then
    return json_build_object('error', 'Password already set');
  end if;

  update auth.users
  set
    encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
    updated_at = now()
  where id = user_id;

  if not found then
    return json_build_object('error', 'Could not set password');
  end if;

  update public.profiles
  set password_set_at = now(), updated_at = now()
  where id = user_id;

  return json_build_object('ok', true);
end;
$$;

revoke all on function public.setup_initial_password(text, text) from public;
grant execute on function public.setup_initial_password(text, text) to anon, authenticated, service_role;
