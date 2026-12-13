-- Row-level security and review workflow. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(25);

-- ---------------------------------------------------------------------------
-- Fixtures (as the table owner, so RLS does not apply)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'other@example.test', 'authenticated', 'authenticated');

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';

-- Ids, names and coordinates chosen so they can't collide with real or demo data already loaded.
insert into public.states (id, name, slug) values (9901, 'Testland', 'testland');
insert into public.districts (id, state_id, name, slug) values (990101, 9901, 'Test District', 'test-district');

insert into public.stores (store_code, slug, address, pin_code, state_id, district_id, location, is_active)
values
  ('TEST0001', 'test0001', '12 Zebra Crossing Lane', '744101', 9901, 990101, st_setsrid(st_makepoint(92.7270, 11.6230), 4326)::geography, true),
  ('TEST0002', 'test0002', '40 Quokka Quay Road', '744102', 9901, 990101, st_setsrid(st_makepoint(92.7280, 11.6200), 4326)::geography, true),
  ('TEST0003', 'test0003', 'Closed store, Pelican Point', '744103', 9901, 990101, st_setsrid(st_makepoint(92.7600, 11.6260), 4326)::geography, false);

create temporary table ids as
select (select id from public.stores where store_code = 'TEST0001') as store1,
       (select id from public.stores where store_code = 'TEST0002') as store2;
grant select on ids to anon, authenticated;

insert into public.import_runs (source, status) values ('fixture', 'succeeded');

-- Helpers to act as a given user.
create or replace function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------------------
-- New users get a profile
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.profiles where email like '%@example.test'), 3, 'every new auth user gets a profile row, with their email');

-- ---------------------------------------------------------------------------
-- Anonymous visitors
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*)::int from public.stores where state_id = 9901), 2, 'anon sees only active stores');
select is((select count(*)::int from public.import_runs), 0, 'anon cannot read import runs');
select throws_ok(
  $$ insert into public.stores (store_code, slug, address, state_id, district_id) values ('HACK0001', 'hack0001', 'x', 1, 10) $$,
  '42501', null, 'anon cannot insert stores');
select throws_ok(
  $$ insert into public.claims (store_id, message) values ((select store1 from ids), 'I own this store, honestly') $$,
  '42501', null, 'anon cannot file a claim');

select is((select count(*)::int from public.nearby_stores(11.6220, 92.7275, 5, 10)), 2, 'nearby_stores finds the two active stores');
select is((select store_code from public.nearby_stores(11.6230, 92.7270, 5, 10) limit 1), 'TEST0001', 'nearby_stores sorts by distance');
select is((select count(*)::int from public.nearby_stores(11.6260, 92.7600, 0.5, 10)), 0, 'nearby_stores never returns an inactive store');
select is((select store_code from public.search_stores('744102')), 'TEST0002', 'search_stores matches an exact PIN code');
select is((select store_code from public.search_stores('Quokka Quay') limit 1), 'TEST0002', 'search_stores matches an address');

-- ---------------------------------------------------------------------------
-- A signed-in user who wants to claim a store
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');

select lives_ok(
  $$ insert into public.claims (store_id, message) values ((select store1 from ids), 'I run this kendra, store code TEST0001') $$,
  'a user can file a claim');
select throws_ok(
  $$ insert into public.claims (store_id, message, status) values ((select store2 from ids), 'Approve myself please', 'approved') $$,
  '42501', null, 'a user cannot set the status of their own claim');
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b1' $$,
  '42501', null, 'a user cannot make themselves an admin');
select throws_ok(
  $$ select public.review_claim((select id from public.claims where store_id = (select store1 from ids)), true) $$,
  '42501', null, 'a user cannot approve claims');
select throws_ok(
  $$ insert into public.store_details (store_id, phone) values ((select store1 from ids), '080 1234 5678') $$,
  '42501', null, 'a user cannot edit details before owning the store');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.claims where store_id in (select store1 from ids union select store2 from ids)), 0, 'users cannot see other users'' claims');
select lives_ok(
  $$ insert into public.edit_suggestions (store_id, field, value) values ((select store2 from ids), 'opening_hours', '9am to 9pm, every day') $$,
  'any signed-in user can suggest an edit');

-- ---------------------------------------------------------------------------
-- Admin review
-- ---------------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.claims where status = 'pending' and store_id in (select store1 from ids union select store2 from ids)), 1, 'admins see every pending claim');
select is(
  (select status::text from public.review_claim((select id from public.claims where status = 'pending' and store_id = (select store1 from ids)), true, 'Checked the drug licence')),
  'approved', 'an admin can approve a claim');
select is((select count(*)::int from public.store_owners where user_id = '00000000-0000-0000-0000-0000000000b1'), 1, 'approving a claim makes the user an owner');
select is(
  (select status::text from public.review_suggestion((select id from public.edit_suggestions where store_id = (select store2 from ids)), true)),
  'approved', 'an admin can approve a suggestion');
select is((select opening_hours from public.store_details where store_id = (select store2 from ids)), '9am to 9pm, every day', 'an approved suggestion is applied to the store');

-- ---------------------------------------------------------------------------
-- The new owner
-- ---------------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select lives_ok(
  $$ insert into public.store_details (store_id, phone, opening_hours) values ((select store1 from ids), '080 1234 5678', '8am to 10pm') $$,
  'an owner can publish details for their store');
select lives_ok(
  $$ update public.store_details set opening_hours = 'Hacked' where store_id = (select store2 from ids) $$,
  'an update on someone else''s store runs but touches no rows');
select is((select opening_hours from public.store_details where store_id = (select store2 from ids)), '9am to 9pm, every day',
  'an owner cannot edit someone else''s store');

select * from finish();
rollback;
