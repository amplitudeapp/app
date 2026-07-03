-- Configure Stripe monthly price ID (run in Supabase SQL Editor after creating the price in Stripe)
-- Replace price_xxx with your real Stripe Price ID (mode test or live)

insert into public.app_settings (key, value)
values ('stripe_monthly_price_id', 'price_REMPLACEZ_MOI')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- Or insert into stripe_products (preferred if using admin back-office):
-- insert into public.stripe_products (
--   stripe_product_id,
--   stripe_monthly_price_id,
--   name,
--   monthly_price,
--   active
-- ) values (
--   'prod_REMPLACEZ_MOI',
--   'price_REMPLACEZ_MOI',
--   'Amplitude Premium',
--   39.00,
--   true
-- );
