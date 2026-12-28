-- Which Stripe account bills a member, and who may change it.
-- Run with: scripts/test-db.sh
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'fr-member@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other-member@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'no-customer@test.local', '{}');

select has_column('public', 'profiles', 'stripe_account', 'profiles has stripe_account');
select is(stripe_account, 'fr', 'a new profile is billed by the FR account')
  from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';

select throws_ok(
  $$update public.profiles set stripe_account = 'us' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'stripe_account only accepts fr or ae');
select throws_ok(
  $$update public.profiles set stripe_account = null where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23502', null, 'stripe_account cannot be null');

-- A member cannot move herself to another account.
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
update public.profiles set stripe_account = 'ae', first_name = 'Renamed'
  where id = '00000000-0000-0000-0000-0000000000a1';
reset role;
select is(stripe_account, 'fr', 'member cannot change her own stripe_account')
  from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';
select is(first_name, 'Renamed', 'member can still edit her own name')
  from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';

-- The backend moves members to the UAE account.
set local role service_role;
update public.profiles set stripe_account = 'ae' where id = '00000000-0000-0000-0000-0000000000a1';
reset role;
select is(stripe_account, 'ae', 'service role can move a member to ae')
  from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';

-- One Stripe customer belongs to one member.
update public.profiles set stripe_customer_id = 'cus_shared' where id = '00000000-0000-0000-0000-0000000000a1';
select throws_ok(
  $$update public.profiles set stripe_customer_id = 'cus_shared' where id = '00000000-0000-0000-0000-0000000000a2'$$,
  '23505', null, 'two profiles cannot share a stripe_customer_id');
select lives_ok(
  $$update public.profiles set stripe_customer_id = null
    where id in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3')$$,
  'many profiles can have no stripe_customer_id');

-- Products carry the account their prices live on.
insert into public.stripe_products (stripe_product_id, name) values ('prod_account_test', 'Monthly');
select is(stripe_account, 'fr', 'a product defaults to the FR account')
  from public.stripe_products where stripe_product_id = 'prod_account_test';
select lives_ok(
  $$insert into public.stripe_products (stripe_product_id, name, stripe_account) values ('prod_ae_test', 'Monthly', 'ae')$$,
  'a product can live on the ae account');
select throws_ok(
  $$update public.stripe_products set stripe_account = 'us' where stripe_product_id = 'prod_account_test'$$,
  '23514', null, 'product stripe_account only accepts fr or ae');

select * from finish();
rollback;
