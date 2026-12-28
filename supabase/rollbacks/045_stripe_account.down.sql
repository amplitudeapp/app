-- Harmless while every profile is still 'fr'. Do not run once a member has
-- moved to 'ae': the code deployed with 045 relies on the column.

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

drop index if exists public.profiles_stripe_customer_id_uniq;
create index if not exists profiles_stripe_customer_id_idx on public.profiles (stripe_customer_id);

alter table public.stripe_products drop column if exists stripe_account;
alter table public.profiles drop column if exists stripe_account;
