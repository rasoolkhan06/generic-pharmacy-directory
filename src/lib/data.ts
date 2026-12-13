import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "@/lib/supabase/public";

export type StoreListing = {
  id: number;
  store_code: string;
  slug: string;
  address: string;
  pin_code: string | null;
  state_id: number;
  state_name: string;
  state_slug: string;
  district_id: number;
  district_name: string;
  district_slug: string;
  lat: number | null;
  lng: number | null;
  is_active: boolean;
  updated_at: string;
};

export type NearbyStore = Pick<
  StoreListing,
  "id" | "store_code" | "slug" | "address" | "pin_code" | "state_name" | "state_slug" | "district_name" | "district_slug" | "lat" | "lng"
> & { distance_km: number };

export type StoreDetails = { phone: string | null; opening_hours: string | null; notes: string | null; updated_at: string };

export type StateSummary = { id: number; name: string; slug: string; store_count: number };
export type DistrictSummary = {
  id: number;
  state_id: number;
  state_slug: string;
  state_name: string;
  name: string;
  slug: string;
  store_count: number;
};

/** Every public read goes through here: anon client, cached, tagged so writes can refresh it. */
function fail(what: string, error: { message: string } | null): never {
  throw new Error(`Could not load ${what}: ${error?.message ?? "unknown error"}`);
}

export async function getStats() {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const db = publicClient();
  const [stores, states, districts, refreshed] = await Promise.all([
    db.from("stores").select("id", { count: "exact", head: true }),
    db.from("state_summary").select("id", { count: "exact", head: true }),
    db.from("district_summary").select("id", { count: "exact", head: true }),
    db.rpc("last_refreshed_at"),
  ]);
  if (stores.error) fail("store count", stores.error);
  return {
    stores: stores.count ?? 0,
    states: states.count ?? 0,
    districts: districts.count ?? 0,
    lastRefreshed: (refreshed.data as string | null) ?? null,
  };
}

export async function getStates(): Promise<StateSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const { data, error } = await publicClient().from("state_summary").select("*").order("name");
  if (error) fail("states", error);
  return data;
}

export async function getState(stateSlug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const db = publicClient();
  const { data: state, error } = await db.from("state_summary").select("*").eq("slug", stateSlug).maybeSingle();
  if (error) fail("state", error);
  if (!state) return null;
  const { data: districts, error: dErr } = await db
    .from("district_summary")
    .select("*")
    .eq("state_id", state.id)
    .order("name");
  if (dErr) fail("districts", dErr);
  return { state: state as StateSummary, districts: districts as DistrictSummary[] };
}

export async function getDistrict(stateSlug: string, districtSlug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const db = publicClient();
  const { data: district, error } = await db
    .from("district_summary")
    .select("*")
    .eq("state_slug", stateSlug)
    .eq("slug", districtSlug)
    .maybeSingle();
  if (error) fail("district", error);
  if (!district) return null;
  const { data: stores, error: sErr } = await db
    .from("store_listing")
    .select("*")
    .eq("district_id", district.id)
    .order("pin_code", { nullsFirst: false })
    .order("address")
    .limit(1000);
  if (sErr) fail("stores", sErr);
  return { district: district as DistrictSummary, stores: stores as StoreListing[] };
}

export async function getStore(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("directory", `store:${slug}`);
  const db = publicClient();
  const { data: store, error } = await db.from("store_listing").select("*").eq("slug", slug).maybeSingle();
  if (error) fail("store", error);
  if (!store) return null;
  const [{ data: details }, { data: neighbours }] = await Promise.all([
    db.from("store_details").select("phone, opening_hours, notes, updated_at").eq("store_id", store.id).maybeSingle(),
    store.lat !== null && store.lng !== null
      ? db.rpc("nearby_stores", { p_lat: store.lat, p_lng: store.lng, p_radius_km: 10, p_limit: 6 })
      : Promise.resolve({ data: [] as NearbyStore[] }),
  ]);
  return {
    store: store as StoreListing,
    details: (details as StoreDetails | null) ?? null,
    neighbours: ((neighbours ?? []) as NearbyStore[]).filter((n) => n.id !== store.id).slice(0, 5),
  };
}

/** Nearby search. Coordinates are rounded to about 100 m, so nearby visitors share a cache entry. */
export async function getNearby(lat: number, lng: number): Promise<NearbyStore[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const { data, error } = await publicClient().rpc("nearby_stores", {
    p_lat: Math.round(lat * 1000) / 1000,
    p_lng: Math.round(lng * 1000) / 1000,
    p_radius_km: 25,
    p_limit: 30,
  });
  if (error) fail("nearby stores", error);
  return data as NearbyStore[];
}

export async function searchStores(query: string): Promise<StoreListing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("directory");
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const { data, error } = await publicClient().rpc("search_stores", { p_query: q, p_limit: 40 });
  if (error) fail("search results", error);
  return data as StoreListing[];
}

export async function getStoreSlugsPage(page: number, pageSize: number) {
  "use cache";
  cacheLife("days");
  cacheTag("directory");
  const from = page * pageSize;
  const { data, error } = await publicClient()
    .from("stores")
    .select("slug, updated_at")
    .order("id")
    .range(from, from + pageSize - 1);
  if (error) fail("store list", error);
  return data as { slug: string; updated_at: string }[];
}

export async function getDistrictPaths() {
  "use cache";
  cacheLife("days");
  cacheTag("directory");
  const { data, error } = await publicClient().from("district_summary").select("state_slug, slug").limit(5000);
  if (error) fail("district list", error);
  return data as { state_slug: string; slug: string }[];
}
