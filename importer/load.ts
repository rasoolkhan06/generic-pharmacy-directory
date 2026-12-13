import type { Sql } from "postgres";
import type { ParsedStore } from "./parse";

export type LoadResult = {
  inserted: number;
  updated: number;
  deactivated: number;
  deactivationSkipped: string | null;
};

/**
 * Below this share of the currently active stores, a run is treated as incomplete
 * (a source outage or a half-fetched list) and nothing is deactivated.
 */
export const COMPLETENESS_THRESHOLD = 0.9;

function uniqueBy<T>(items: T[], key: (t: T) => string | number): T[] {
  const map = new Map<string | number, T>();
  for (const item of items) map.set(key(item), item);
  return [...map.values()];
}

/** Merge one full snapshot of stores into the database, in a single transaction. */
export async function loadStores(sql: Sql, stores: ParsedStore[]): Promise<LoadResult> {
  return sql.begin(async (tx) => {
    const states = uniqueBy(stores, (s) => s.stateId).map((s) => ({ id: s.stateId, name: s.stateName, slug: s.stateSlug }));
    const districts = uniqueBy(stores, (s) => s.districtId).map((s) => ({
      id: s.districtId,
      state_id: s.stateId,
      name: s.districtName,
      slug: s.districtSlug,
    }));

    // Two districts in one state can share a slug after normalising (e.g. stray punctuation). Make them unique.
    const taken = new Map<string, number>();
    for (const d of districts) {
      const key = `${d.state_id}/${d.slug}`;
      if (taken.has(key) && taken.get(key) !== d.id) d.slug = `${d.slug}-${d.id}`;
      taken.set(`${d.state_id}/${d.slug}`, d.id);
    }

    if (states.length) {
      await tx`
        insert into public.states ${tx(states, "id", "name", "slug")}
        on conflict (id) do update set name = excluded.name, slug = excluded.slug
        where (states.name, states.slug) is distinct from (excluded.name, excluded.slug)`;
    }
    if (districts.length) {
      await tx`
        insert into public.districts ${tx(districts, "id", "state_id", "name", "slug")}
        on conflict (id) do update set state_id = excluded.state_id, name = excluded.name, slug = excluded.slug
        where (districts.state_id, districts.name, districts.slug)
          is distinct from (excluded.state_id, excluded.name, excluded.slug)`;
    }

    // "on commit drop" only fires when the outermost transaction commits. If the caller already opened
    // one (tests do, and so could a future batch job), a second load would find the old table here.
    await tx`drop table if exists pg_temp.staging`;
    await tx`
      create temporary table staging (
        store_code text primary key,
        slug text not null,
        address text not null,
        pin_code text,
        state_id integer not null,
        district_id integer not null,
        lat double precision,
        lng double precision
      ) on commit drop`;

    const rows = stores.map((s) => ({
      store_code: s.storeCode,
      slug: s.slug,
      address: s.address,
      pin_code: s.pinCode,
      state_id: s.stateId,
      district_id: s.districtId,
      lat: s.lat,
      lng: s.lng,
    }));
    for (let i = 0; i < rows.length; i += 1000) {
      const batch = rows.slice(i, i + 1000);
      await tx`insert into staging ${tx(batch, "store_code", "slug", "address", "pin_code", "state_id", "district_id", "lat", "lng")}`;
    }

    const location = tx`case when t.lat is null then null
      else extensions.st_setsrid(extensions.st_makepoint(t.lng, t.lat), 4326)::extensions.geography end`;

    const inserted = await tx`
      insert into public.stores (store_code, slug, address, pin_code, state_id, district_id, location)
      select t.store_code, t.slug, t.address, t.pin_code, t.state_id, t.district_id, ${location}
      from staging t
      on conflict (store_code) do nothing
      returning id`;

    const updated = await tx`
      update public.stores s
         set address = t.address,
             pin_code = t.pin_code,
             state_id = t.state_id,
             district_id = t.district_id,
             location = ${location},
             is_active = true,
             updated_at = now()
        from staging t
       where s.store_code = t.store_code
         and (s.address, s.pin_code, s.state_id, s.district_id, s.is_active, s.location::text)
             is distinct from (t.address, t.pin_code, t.state_id, t.district_id, true, (${location})::text)
      returning s.id`;

    await tx`update public.stores s set last_seen_at = now() from staging t where s.store_code = t.store_code`;

    const [{ active }] = await tx<{ active: number }[]>`
      select count(*)::int as active from public.stores where is_active`;
    const [{ missing }] = await tx<{ missing: number }[]>`
      select count(*)::int as missing from public.stores s
      where s.is_active and not exists (select 1 from staging t where t.store_code = s.store_code)`;
    const previouslyActive = active - inserted.length; // active count before this run's inserts

    let deactivated = 0;
    let deactivationSkipped: string | null = null;
    if (missing > 0) {
      if (previouslyActive > 0 && stores.length < previouslyActive * COMPLETENESS_THRESHOLD) {
        deactivationSkipped =
          `run saw ${stores.length} stores, under ${COMPLETENESS_THRESHOLD * 100}% of the ${previouslyActive} active before it; ` +
          `left ${missing} missing stores active`;
      } else {
        const gone = await tx`
          update public.stores s set is_active = false, updated_at = now()
          where s.is_active and not exists (select 1 from staging t where t.store_code = s.store_code)
          returning s.id`;
        deactivated = gone.length;
      }
    }

    await tx`drop table staging`;
    return { inserted: inserted.length, updated: updated.length, deactivated, deactivationSkipped };
  });
}
