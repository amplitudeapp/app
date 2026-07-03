-- Stripe Payment Link URL for subscription checkout

alter table public.stripe_products
  add column if not exists stripe_payment_link_id text,
  add column if not exists stripe_payment_link_url text;
