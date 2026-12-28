-- A UAE Payment Link always creates a new Stripe customer, so a returning member
-- who pays with her email cannot be proven to be the same member. That live,
-- billing subscription is never linked to her billing columns: it is recorded here
-- so support can link or refund it and the saas can see (and cancel) it.
-- Rollback: supabase/rollbacks/046_pending_ae_subscription.down.sql

alter table public.profiles
  add column if not exists pending_ae_subscription_id text,
  add column if not exists pending_ae_customer_id text,
  add column if not exists pending_ae_flagged_at timestamptz;

-- Same lock as 045, plus the pending columns.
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
    new.pending_ae_subscription_id := old.pending_ae_subscription_id;
    new.pending_ae_customer_id := old.pending_ae_customer_id;
    new.pending_ae_flagged_at := old.pending_ae_flagged_at;
    new.password_set_at := coalesce(old.password_set_at, new.password_set_at);
  end if;
  return new;
end;
$$;
