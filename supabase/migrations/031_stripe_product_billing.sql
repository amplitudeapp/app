-- Types de facturation : mensuel, annuel, paiement unique (à vie).
alter table public.stripe_products
  add column if not exists billing_type text not null default 'monthly'
    check (billing_type in ('monthly', 'annual', 'lifetime')),
  add column if not exists stripe_price_id text,
  add column if not exists sort_order int not null default 0;

update public.stripe_products
set stripe_price_id = coalesce(stripe_monthly_price_id, stripe_annual_price_id)
where stripe_price_id is null;

update public.stripe_products
set billing_type = 'annual'
where billing_type = 'monthly'
  and stripe_annual_price_id is not null
  and stripe_monthly_price_id is null;

create index if not exists stripe_products_sort_order_idx on public.stripe_products (sort_order, created_at desc);
