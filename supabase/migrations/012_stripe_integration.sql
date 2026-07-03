-- Stripe integration: settings, products, promo codes, profile extensions

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger app_settings_updated_at
  before update on public.app_settings
  for each row execute procedure public.set_updated_at();

alter table public.app_settings enable row level security;

create table if not exists public.stripe_products (
  id uuid primary key default gen_random_uuid(),
  stripe_product_id text not null unique,
  stripe_monthly_price_id text,
  stripe_annual_price_id text,
  name text not null,
  description text,
  monthly_price numeric(10, 2),
  annual_price numeric(10, 2),
  trial_days int,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stripe_products_active_idx on public.stripe_products(active);

create trigger stripe_products_updated_at
  before update on public.stripe_products
  for each row execute procedure public.set_updated_at();

alter table public.stripe_products enable row level security;

create policy "stripe_products_read" on public.stripe_products
  for select using (true);

create table if not exists public.stripe_promo_codes (
  id uuid primary key default gen_random_uuid(),
  stripe_product_id uuid references public.stripe_products(id) on delete cascade,
  stripe_coupon_id text not null,
  stripe_promotion_code_id text not null unique,
  code text not null,
  percent_off numeric(5, 2),
  amount_off numeric(10, 2),
  currency text default 'eur',
  duration text not null check (duration in ('once', 'forever', 'repeating')),
  duration_in_months int,
  max_redemptions int,
  redeem_by timestamptz,
  times_redeemed int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists stripe_promo_codes_product_idx on public.stripe_promo_codes(stripe_product_id);

alter table public.stripe_promo_codes enable row level security;

create policy "stripe_promo_codes_read" on public.stripe_promo_codes
  for select using (true);

alter table public.profiles
  add column if not exists stripe_customer_id text,
  add column if not exists subscription_plan text,
  add column if not exists stripe_subscription_id text;

alter table public.subscriptions
  add column if not exists stripe_subscription_id text,
  add column if not exists stripe_price_id text,
  add column if not exists stripe_product_id uuid references public.stripe_products(id) on delete set null;

create index if not exists profiles_stripe_customer_id_idx on public.profiles(stripe_customer_id);
