-- Summaries for browse pages, and the email on profiles so admins can contact claimants.

create view public.state_summary
with (security_invoker = true)
as
select st.id, st.name, st.slug, count(s.id)::int as store_count
from public.states st
join public.stores s on s.state_id = st.id and s.is_active
group by st.id;

create view public.district_summary
with (security_invoker = true)
as
select d.id, d.state_id, st.slug as state_slug, st.name as state_name, d.name, d.slug, count(s.id)::int as store_count
from public.districts d
join public.states st on st.id = d.state_id
join public.stores s on s.district_id = d.id and s.is_active
group by d.id, st.id;

-- When the data was last refreshed. import_runs is admin-only, so expose just this one value.
create function public.last_refreshed_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(finished_at) from public.import_runs where status = 'succeeded';
$$;

grant execute on function public.last_refreshed_at() to anon, authenticated;

-- Admins review claims and need to reach the person. Copy the email at sign-up; it is only visible
-- to the user themselves and to admins (profiles RLS).
alter table public.profiles add column email text;

update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''), new.email);
  return new;
end;
$$;
