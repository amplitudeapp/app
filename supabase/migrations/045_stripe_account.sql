-- Members move from the FR Stripe account to the UAE one in waves, so each
-- profile records which account bills it. Every existing row stays 'fr'.
-- Before applying: supabase/manual/045_precheck_duplicate_customers.sql must return 0 rows.
-- Rollback: supabase/rollbacks/045_stripe_account.down.sql

alter table public.profiles
  add column if not exists stripe_account text not null default 'fr';
alter table public.profiles drop constraint if exists profiles_stripe_account_check;
alter table public.profiles
  add constraint profiles_stripe_account_check check (stripe_account in ('fr', 'ae'));

alter table public.stripe_products
  add column if not exists stripe_account text not null default 'fr';
alter table public.stripe_products drop constraint if exists stripe_products_stripe_account_check;
alter table public.stripe_products
  add constraint stripe_products_stripe_account_check check (stripe_account in ('fr', 'ae'));

-- Webhooks find the member by customer id: two profiles on one customer made
-- maybeSingle() fail and the event was dropped.
drop index if exists public.profiles_stripe_customer_id_idx;
create unique index if not exists profiles_stripe_customer_id_uniq
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

-- Same lock as 044, plus stripe_account.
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
    new.stripe_account := old.stripe_account;
    new.password_set_at := coalesce(old.password_set_at, new.password_set_at);
  end if;
  return new;
end;
$$;
