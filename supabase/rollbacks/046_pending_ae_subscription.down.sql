-- Check first that no row has pending_ae_subscription_id set: those are paid UAE
-- subscriptions waiting for support, and dropping the column loses the trace.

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

alter table public.profiles drop column if exists pending_ae_flagged_at;
alter table public.profiles drop column if exists pending_ae_customer_id;
alter table public.profiles drop column if exists pending_ae_subscription_id;
