-- Who may read paid content and personal data, and who may change billing state.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- ─── Fixtures (as postgres, RLS bypassed) ─────────────────────────────

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'free@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'active@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'trial@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000d', 'expired@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'lifetime@test.local', '{}');

update public.profiles set subscription_status = 'active', subscription_expires_at = now() + interval '20 days',
  password_set_at = now()
  where id = '00000000-0000-0000-0000-00000000000b';
update public.profiles set subscription_status = 'trial', subscription_expires_at = now() + interval '5 days'
  where id = '00000000-0000-0000-0000-00000000000c';
update public.profiles set subscription_status = 'active', subscription_expires_at = now() - interval '1 day'
  where id = '00000000-0000-0000-0000-00000000000d';
update public.profiles set subscription_status = 'active', subscription_expires_at = null
  where id = '00000000-0000-0000-0000-00000000000e';

delete from public.videos;
delete from public.exercises;
insert into public.videos (id, title, vimeo_video_id, type, status) values
  ('test-published', 'Published', 'https://vimeo.com/1/abc', 'signature', 'published'),
  ('test-draft', 'Draft', 'https://vimeo.com/2/def', 'signature', 'draft');
insert into public.exercises (id, name) values ('test-exercise', 'Exercise');

delete from public.community_posts;
delete from public.stripe_products;
delete from public.stripe_promo_codes;
insert into public.community_posts (id, user_id, content) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'Hello');
insert into public.community_likes (post_id, user_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b');
insert into public.community_comments (post_id, user_id, content) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'Nice');
insert into public.stripe_products (stripe_product_id, name) values ('prod_test', 'Monthly');
insert into public.stripe_promo_codes (stripe_coupon_id, stripe_promotion_code_id, code, duration)
  values ('coupon_test', 'promo_test', 'FREE100', 'forever');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- ─── Anonymous visitor ────────────────────────────────────────────────

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*) from public.videos), 0::bigint, 'anon reads no videos');
select is((select count(*) from public.exercises), 0::bigint, 'anon reads no exercises');
select is((select count(*) from public.profiles), 0::bigint, 'anon reads no profiles');
select is((select count(*) from public.community_posts), 0::bigint, 'anon reads no community posts');
select is((select count(*) from public.community_comments), 0::bigint, 'anon reads no community comments');
select is((select count(*) from public.community_likes), 0::bigint, 'anon reads no community likes');
select throws_ok('select count(*) from public.community_posts_feed', '42501', null, 'anon cannot query the community feed view');
select is((select count(*) from public.stripe_promo_codes), 0::bigint, 'anon reads no promo codes');
select is((select count(*) from public.stripe_products), 0::bigint, 'anon reads no Stripe products');
select throws_ok(
  $$select public.enqueue_notification('00000000-0000-0000-0000-00000000000b', 'system', 'Spam', 'Spam', '{}'::jsonb, null, now())$$,
  '42501', null, 'anon cannot queue push notifications');
select throws_ok('select public.enqueue_premium_upsell_reminders()', '42501', null, 'anon cannot trigger upsell reminders');
select throws_ok($$select public.get_auth_user_id_by_email('active@test.local')$$, '42501', null, 'anon cannot map an email to a user id');

-- ─── Logged in without a subscription ─────────────────────────────────

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*) from public.videos), 0::bigint, 'free member reads no videos');
select is((select count(*) from public.exercises), 0::bigint, 'free member reads no exercises');
select ok((select count(*) from public.profiles) >= 1, 'free member still reads profiles (community names)');
select is((select count(*) from public.community_posts), 1::bigint, 'member still reads community posts');
select is((select count(*) from public.community_posts_feed), 1::bigint, 'member still reads the community feed');
select is((select count(*) from public.community_likes), 1::bigint, 'member still reads community likes');
select is((select count(*) from public.community_comments), 1::bigint, 'member still reads community comments');
select is((select count(*) from public.stripe_products), 1::bigint, 'member still reads Stripe products');
select is((select count(*) from public.stripe_promo_codes), 0::bigint, 'member reads no promo codes');

-- ─── Subscribers ──────────────────────────────────────────────────────

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select results_eq('select id from public.videos', array['test-published'], 'active member reads published videos only');
select is((select count(*) from public.exercises), 1::bigint, 'active member reads exercises');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*) from public.videos), 1::bigint, 'trial member reads published videos');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*) from public.videos), 0::bigint, 'expired member reads no videos');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select count(*) from public.videos), 1::bigint, 'lifetime member reads published videos');

-- ─── A member cannot grant herself a subscription ─────────────────────

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.profiles
  set subscription_status = 'active',
      subscription_expires_at = now() + interval '10 years',
      subscription_plan = 'lifetime',
      stripe_customer_id = 'cus_forged',
      first_name = 'Renamed'
  where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*) from public.videos), 0::bigint, 'self-upgrade does not unlock videos');

reset role;
select is(subscription_status, 'none', 'self-upgrade leaves status unchanged')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(subscription_expires_at, null, 'self-upgrade leaves expiry unchanged')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(subscription_plan, null, 'self-upgrade leaves plan unchanged')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(stripe_customer_id, null, 'self-upgrade leaves Stripe customer unchanged')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select is(first_name, 'Renamed', 'member can still edit her own name')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';

-- A member cannot wipe her password marker to reopen the first-password flow.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.profiles set password_set_at = null where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select isnt(password_set_at, null, 'member cannot clear password_set_at')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000b';

-- Setting a password from the app still records it (updatePassword in auth.ts).
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update public.profiles set password_set_at = now() where id = '00000000-0000-0000-0000-00000000000c';
reset role;
select isnt(password_set_at, null, 'member can record her first password')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000c';

-- Commenting still works: the notification trigger runs with owner rights.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select lives_ok($$insert into public.community_comments (post_id, user_id, content)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000c', 'Bravo')$$,
  'member can still comment (notification trigger)');
select throws_ok(
  $$select public.enqueue_notification('00000000-0000-0000-0000-00000000000b', 'system', 'Spam', 'Spam', '{}'::jsonb, null, now())$$,
  '42501', null, 'member cannot queue push notifications');
reset role;

-- An expired member cannot extend herself either.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
update public.profiles set subscription_expires_at = now() + interval '1 year'
  where id = '00000000-0000-0000-0000-00000000000d';
reset role;
select ok(subscription_expires_at < now(), 'expired member cannot push her expiry')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000d';

-- ─── The backend (service role) still manages billing ────────────────

set local role service_role;
update public.profiles set subscription_status = 'active'
  where id = '00000000-0000-0000-0000-00000000000a';
reset role;
select is(subscription_status, 'active', 'service role can update subscription status')
  from public.profiles where id = '00000000-0000-0000-0000-00000000000a';

set local role service_role;
select lives_ok('select public.enqueue_premium_upsell_reminders()', 'service role can still run reminders');
reset role;

select * from finish();
rollback;
