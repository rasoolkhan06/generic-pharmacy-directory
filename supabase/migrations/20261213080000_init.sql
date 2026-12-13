-- Generic Pharmacy Directory: initial schema.
--
-- Data flow:
--   importer (service role) -> states, districts, stores, import_runs
--   visitors (anon)         -> read active stores and approved details
--   signed-in users         -> claim a store, suggest edits
--   store owners            -> edit their own store's details
--   admins                  -> review claims and suggestions, see import runs
--
-- Personal data from the source (operator name, mobile number) is never stored.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Users and roles
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('user', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  role public.app_role not null default 'user',
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. role is only changed by an admin or the service role.';

-- New auth users get a profile automatically.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Used inside policies. security definer so it can read profiles without recursing through RLS.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Geography and stores (written only by the importer)
-- ---------------------------------------------------------------------------

create table public.states (
  id integer primary key,          -- id from the source, so re-imports line up
  name text not null,
  slug text not null unique
);

create table public.districts (
  id integer primary key,          -- id from the source
  state_id integer not null references public.states (id),
  name text not null,
  slug text not null,
  unique (state_id, slug)
);

create index districts_state_id_idx on public.districts (state_id);

create table public.stores (
  id bigint generated always as identity primary key,
  store_code text not null unique check (store_code ~ '^[A-Z0-9]{4,20}$'),
  slug text not null unique,
  address text not null,
  pin_code text check (pin_code ~ '^[1-9][0-9]{5}$'),
  state_id integer not null references public.states (id),
  district_id integer not null references public.districts (id),
  location extensions.geography (point, 4326),
  is_active boolean not null default true,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.stores.is_active is 'False when the store was missing from the latest complete import.';

create index stores_location_idx on public.stores using gist (location);
create index stores_district_id_idx on public.stores (district_id);
create index stores_state_id_idx on public.stores (state_id);
create index stores_pin_code_idx on public.stores (pin_code);
create index stores_address_trgm_idx on public.stores using gin (address extensions.gin_trgm_ops);

create table public.import_runs (
  id bigint generated always as identity primary key,
  source text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows_seen integer not null default 0,
  rows_rejected integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  deactivated integer not null default 0,
  error text
);

-- ---------------------------------------------------------------------------
-- Owner-maintained details, claims and suggestions
-- ---------------------------------------------------------------------------

create table public.store_owners (
  store_id bigint not null references public.stores (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

create index store_owners_user_id_idx on public.store_owners (user_id);

create function public.is_store_owner(p_store_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.store_owners
    where store_id = p_store_id and user_id = (select auth.uid())
  );
$$;

create table public.store_details (
  store_id bigint primary key references public.stores (id) on delete cascade,
  phone text check (phone ~ '^[0-9+ -]{6,20}$'),
  opening_hours text check (char_length(opening_hours) <= 200),
  notes text check (char_length(notes) <= 500),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.store_details is 'Public business details. Written by store owners, or by an admin approving a suggestion.';

create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.claims (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.stores (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 10 and 1000),
  status public.review_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- One open claim per user per store.
create unique index claims_one_pending_idx on public.claims (store_id, user_id) where status = 'pending';
create index claims_status_idx on public.claims (status, created_at);

create table public.edit_suggestions (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.stores (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field text not null check (field in ('phone', 'opening_hours', 'notes')),
  value text not null check (char_length(value) between 1 and 500),
  status public.review_status not null default 'pending',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index edit_suggestions_status_idx on public.edit_suggestions (status, created_at);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.states enable row level security;
alter table public.districts enable row level security;
alter table public.stores enable row level security;
alter table public.import_runs enable row level security;
alter table public.store_owners enable row level security;
alter table public.store_details enable row level security;
alter table public.claims enable row level security;
alter table public.edit_suggestions enable row level security;

-- profiles: see your own, admins see all. Users may only change their display name.
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Reference data and stores: public read. No write policies, so only the service role writes.
create policy "states: public read" on public.states for select to anon, authenticated using (true);
create policy "districts: public read" on public.districts for select to anon, authenticated using (true);

create policy "stores: public read of active stores" on public.stores
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));

revoke insert, update, delete on public.states, public.districts, public.stores, public.import_runs from anon, authenticated;

create policy "import_runs: admin read" on public.import_runs
  for select to authenticated
  using ((select public.is_admin()));

-- store_owners: you see your own ownerships; admins see all. Written only by review_claim().
create policy "store_owners: read own or admin" on public.store_owners
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.store_owners from anon, authenticated;

-- store_details: public read; owners (and admins) write their own store's row.
create policy "store_details: public read" on public.store_details
  for select to anon, authenticated using (true);

create policy "store_details: owner insert" on public.store_details
  for insert to authenticated
  with check ((select public.is_store_owner(store_id)) or (select public.is_admin()));

create policy "store_details: owner update" on public.store_details
  for update to authenticated
  using ((select public.is_store_owner(store_id)) or (select public.is_admin()))
  with check ((select public.is_store_owner(store_id)) or (select public.is_admin()));

revoke insert, update, delete on public.store_details from anon, authenticated;
grant insert (store_id, phone, opening_hours, notes), update (phone, opening_hours, notes) on public.store_details to authenticated;

-- claims: a signed-in user files a claim for themselves and sees their own. Review goes through review_claim().
create policy "claims: insert own" on public.claims
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "claims: read own or admin" on public.claims
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.claims from anon, authenticated;
grant insert (store_id, message) on public.claims to authenticated;

-- edit_suggestions: same shape as claims.
create policy "edit_suggestions: insert own" on public.edit_suggestions
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "edit_suggestions: read own or admin" on public.edit_suggestions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.edit_suggestions from anon, authenticated;
grant insert (store_id, field, value) on public.edit_suggestions to authenticated;

-- Keep updated_at honest on store_details, whoever writes it.
create function public.touch_store_details()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;

create trigger store_details_touch
  before insert or update on public.store_details
  for each row execute function public.touch_store_details();

-- ---------------------------------------------------------------------------
-- Admin review actions (one transaction each)
-- ---------------------------------------------------------------------------

create function public.review_claim(p_claim_id bigint, p_approve boolean, p_note text default null)
returns public.claims
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.claims;
begin
  if not public.is_admin() then
    raise exception 'only admins can review claims' using errcode = '42501';
  end if;

  update public.claims
     set status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end,
         review_note = p_note,
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_claim_id and status = 'pending'
  returning * into c;

  if c.id is null then
    raise exception 'claim % is not pending', p_claim_id using errcode = 'P0002';
  end if;

  if p_approve then
    insert into public.store_owners (store_id, user_id)
    values (c.store_id, c.user_id)
    on conflict do nothing;
  end if;

  return c;
end;
$$;

create function public.review_suggestion(p_suggestion_id bigint, p_approve boolean)
returns public.edit_suggestions
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.edit_suggestions;
begin
  if not public.is_admin() then
    raise exception 'only admins can review suggestions' using errcode = '42501';
  end if;

  update public.edit_suggestions
     set status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end,
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_suggestion_id and status = 'pending'
  returning * into s;

  if s.id is null then
    raise exception 'suggestion % is not pending', p_suggestion_id using errcode = 'P0002';
  end if;

  if p_approve then
    insert into public.store_details (store_id) values (s.store_id) on conflict do nothing;
    update public.store_details
       set phone = case when s.field = 'phone' then s.value else phone end,
           opening_hours = case when s.field = 'opening_hours' then s.value else opening_hours end,
           notes = case when s.field = 'notes' then s.value else notes end
     where store_id = s.store_id;
  end if;

  return s;
end;
$$;

revoke execute on function public.review_claim(bigint, boolean, text) from public, anon;
revoke execute on function public.review_suggestion(bigint, boolean) from public, anon;
grant execute on function public.review_claim(bigint, boolean, text) to authenticated;
grant execute on function public.review_suggestion(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Search (security invoker: RLS still hides inactive stores)
-- ---------------------------------------------------------------------------

create view public.store_listing
with (security_invoker = true)
as
select
  s.id,
  s.store_code,
  s.slug,
  s.address,
  s.pin_code,
  s.state_id,
  st.name as state_name,
  st.slug as state_slug,
  s.district_id,
  d.name as district_name,
  d.slug as district_slug,
  extensions.st_y(s.location::extensions.geometry) as lat,
  extensions.st_x(s.location::extensions.geometry) as lng,
  s.is_active,
  s.updated_at
from public.stores s
join public.states st on st.id = s.state_id
join public.districts d on d.id = s.district_id;

create function public.nearby_stores(p_lat double precision, p_lng double precision, p_radius_km double precision default 15, p_limit integer default 20)
returns table (
  id bigint, store_code text, slug text, address text, pin_code text,
  state_name text, state_slug text, district_name text, district_slug text,
  lat double precision, lng double precision, distance_km double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  with origin as (
    select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography as g
  )
  select l.id, l.store_code, l.slug, l.address, l.pin_code,
         l.state_name, l.state_slug, l.district_name, l.district_slug,
         l.lat, l.lng,
         round((extensions.st_distance(s.location, o.g) / 1000)::numeric, 2)::double precision as distance_km
  from public.stores s
  cross join origin o
  join public.store_listing l on l.id = s.id
  where extensions.st_dwithin(s.location, o.g, least(greatest(p_radius_km, 0.5), 100) * 1000)
  order by s.location operator(extensions.<->) o.g
  limit least(greatest(p_limit, 1), 50);
$$;

create function public.search_stores(p_query text, p_limit integer default 30)
returns setof public.store_listing
language sql
stable
security invoker
set search_path = ''
as $$
  select l.*
  from public.store_listing l
  where
    case
      when trim(p_query) ~ '^[1-9][0-9]{5}$' then l.pin_code = trim(p_query)
      else l.address operator(extensions.%) trim(p_query)
        or l.district_name ilike '%' || trim(p_query) || '%'
        or l.store_code = upper(trim(p_query))
    end
  order by
    (l.store_code = upper(trim(p_query))) desc,
    extensions.similarity(l.address, trim(p_query)) desc,
    l.store_code
  limit least(greatest(p_limit, 1), 100);
$$;

grant execute on function public.nearby_stores(double precision, double precision, double precision, integer) to anon, authenticated;
grant execute on function public.search_stores(text, integer) to anon, authenticated;
