/**
 * Integration test against the local Supabase database. Skipped when DATABASE_URL is not set.
 * Everything runs inside a transaction that is rolled back, so the database is left as it was.
 */
import "./env";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { loadStores } from "./load";
import { parseRows } from "./parse";

const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;

afterAll(async () => {
  await sql?.end();
});

const row = (n: number, over: Record<string, unknown> = {}) => ({
  storeCode: `ZZTEST${String(n).padStart(4, "0")}`,
  kendraAddress: `${n} Test Road`,
  pinCode: 560001,
  stateId: 9901,
  stateName: "Testland",
  districtId: 990101,
  districtName: "Test District",
  status: 1,
  latitude: "12.97",
  longitude: "77.59",
  ...over,
});

const stores = (rows: Record<string, unknown>[]) => parseRows(rows).stores;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

class Rollback extends Error {}

/**
 * Run fn in a transaction, then roll it back. loadStores' own begin() becomes a savepoint.
 * A load treats its input as the whole country, so each test starts from an empty stores table
 * (inside the transaction) rather than whatever the local database happens to hold.
 */
async function inRollback(fn: (tx: postgres.Sql) => Promise<void>) {
  await sql!
    .begin(async (tx) => {
      await tx`delete from public.stores`;
      await fn(tx as unknown as postgres.Sql);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
}

describe.skipIf(!sql)("loadStores", () => {
  it("inserts, then updates only what changed, then deactivates what disappeared", async () => {
    await inRollback(async (tx) => {
      const first = await loadStores(tx, stores(range(1, 20).map((n) => row(n))));
      expect(first).toEqual({ inserted: 20, updated: 0, deactivated: 0, deactivationSkipped: null });

      // Same snapshot again: nothing to do.
      const again = await loadStores(tx, stores(range(1, 20).map((n) => row(n))));
      expect(again).toEqual({ inserted: 0, updated: 0, deactivated: 0, deactivationSkipped: null });

      // Store 1 moved, store 20 closed, store 21 opened.
      const next = range(1, 19).map((n) => (n === 1 ? row(n, { kendraAddress: "1 New Road", latitude: "13.00" }) : row(n)));
      const third = await loadStores(tx, stores([...next, row(21)]));
      expect(third).toEqual({ inserted: 1, updated: 1, deactivated: 1, deactivationSkipped: null });

      const [moved] = await tx`select address, extensions.st_y(location::extensions.geometry) as lat from public.stores where store_code = 'ZZTEST0001'`;
      expect(moved).toEqual({ address: "1 New Road", lat: 13 });
      const [closed] = await tx`select is_active from public.stores where store_code = 'ZZTEST0020'`;
      expect(closed.is_active).toBe(false);

      // Store 20 reopens.
      const fourth = await loadStores(tx, stores([...next, row(21), row(20)]));
      expect(fourth).toMatchObject({ inserted: 0, updated: 1, deactivated: 0 });
    });
  });

  it("does not deactivate anything when a run looks incomplete", async () => {
    await inRollback(async (tx) => {
      await tx`delete from public.stores`; // start from a known count inside the rollback
      await loadStores(tx, stores(range(1, 20).map((n) => row(n))));
      const partial = await loadStores(tx, stores(range(1, 10).map((n) => row(n))));
      expect(partial.deactivated).toBe(0);
      expect(partial.deactivationSkipped).toMatch(/run saw 10 stores, under 90% of the 20 active/);
      const [{ active }] = await tx`select count(*)::int as active from public.stores where is_active`;
      expect(active).toBe(20);
    });
  });

  it("keeps a store without coordinates and gives it no location", async () => {
    await inRollback(async (tx) => {
      await loadStores(tx, stores([row(1, { latitude: "0", longitude: "0" })]));
      const [s] = await tx`select location is null as no_location from public.stores where store_code = 'ZZTEST0001'`;
      expect(s.no_location).toBe(true);
    });
  });
});
