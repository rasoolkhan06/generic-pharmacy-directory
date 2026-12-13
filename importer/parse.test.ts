import { describe, expect, it } from "vitest";
import { parseRows, slugify } from "./parse";

const row = (over: Record<string, unknown> = {}) => ({
  id: 1,
  contactPerson: "Should Never Be Stored",
  contactNumber: "9999999999",
  storeCode: "PMBJK00001",
  pinCode: 560001,
  stateId: 29,
  districtId: 100,
  stateName: "Karnataka",
  districtName: "Bengaluru Urban",
  kendraAddress: "  12  MG Road,\n Ashok Nagar ",
  status: 1,
  latitude: "12.9750",
  longitude: "77.6070",
  ...over,
});

describe("parseRows", () => {
  it("keeps the public fields and drops the operator's name and phone", () => {
    const { stores, rejected } = parseRows([row()]);
    expect(rejected).toEqual([]);
    expect(stores[0]).toEqual({
      storeCode: "PMBJK00001",
      slug: "pmbjk00001",
      address: "12 MG Road, Ashok Nagar",
      pinCode: "560001",
      stateId: 29,
      stateName: "Karnataka",
      stateSlug: "karnataka",
      districtId: 100,
      districtName: "Bengaluru Urban",
      districtSlug: "bengaluru-urban",
      lat: 12.975,
      lng: 77.607,
    });
    expect(JSON.stringify(stores)).not.toMatch(/Should Never|9999999999/);
  });

  it("skips stores the locator does not list as open", () => {
    const { stores, rejected } = parseRows([row({ status: 0 }), row({ status: null, storeCode: "PMBJK00002" })]);
    expect(stores).toEqual([]);
    expect(rejected.map((r) => r.reason)).toEqual(["not_active", "not_active"]);
  });

  it("drops a location that is zero, outside India, or only half there", () => {
    const { stores } = parseRows([
      row({ storeCode: "AAAA0001", latitude: "0", longitude: "0" }),
      row({ storeCode: "AAAA0002", latitude: "77.6", longitude: "12.9" }), // swapped
      row({ storeCode: "AAAA0003", latitude: "12.97", longitude: "" }),
      row({ storeCode: "AAAA0004", latitude: 28.61, longitude: 77.2 }),
    ]);
    expect(stores.map((s) => [s.lat, s.lng])).toEqual([[null, null], [null, null], [null, null], [28.61, 77.2]]);
  });

  it("keeps a store with a bad PIN code but blanks the PIN", () => {
    const { stores } = parseRows([row({ pinCode: 12345 }), row({ storeCode: "PMBJK00003", pinCode: "0560001" })]);
    expect(stores.map((s) => s.pinCode)).toEqual([null, null]);
  });

  it("rejects bad store codes, empty addresses, duplicates and malformed rows", () => {
    const { stores, rejected } = parseRows([
      row(),
      row(), // duplicate
      row({ storeCode: "PMB JK 1" }),
      row({ storeCode: "PMBJK00009", kendraAddress: "   " }),
      { storeCode: "PMBJK00010" }, // missing state and district
      "not an object",
    ]);
    expect(stores).toHaveLength(1);
    expect(rejected.map((r) => r.reason)).toEqual(["duplicate", "bad_store_code", "missing_address", "invalid_row", "invalid_row"]);
  });

  it("normalises store codes to upper case", () => {
    expect(parseRows([row({ storeCode: " pmbjk00042 " })]).stores[0].storeCode).toBe("PMBJK00042");
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs from place names", () => {
    expect(slugify("Jammu & Kashmir")).toBe("jammu-and-kashmir");
    expect(slugify("  Sri Potti Sriramulu Nellore ")).toBe("sri-potti-sriramulu-nellore");
    expect(slugify("Dadra and Nagar Haveli and Daman and Diu")).toBe("dadra-and-nagar-haveli-and-daman-and-diu");
  });
});
