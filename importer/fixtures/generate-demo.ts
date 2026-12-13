/**
 * Writes importer/fixtures/demo-stores.json: made-up stores in real districts, in the same shape
 * the store locator returns. Store codes start with DEMO and addresses are invented, so demo data
 * is never mistaken for a real store. Deterministic: the same file every run.
 *
 *   npx tsx importer/fixtures/generate-demo.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// State ids follow the Census state codes the locator uses (Andhra Pradesh = 28, Delhi = 7).
// District ids are made up and sit far above real ones.
const DISTRICTS = [
  { stateId: 29, state: "Karnataka", id: 90001, name: "Bengaluru Urban", lat: 12.9716, lng: 77.5946, pin: 560 },
  { stateId: 27, state: "Maharashtra", id: 90002, name: "Mumbai Suburban", lat: 19.1136, lng: 72.8697, pin: 400 },
  { stateId: 27, state: "Maharashtra", id: 90003, name: "Pune", lat: 18.5204, lng: 73.8567, pin: 411 },
  { stateId: 7, state: "Delhi", id: 90004, name: "New Delhi", lat: 28.6139, lng: 77.209, pin: 110 },
  { stateId: 7, state: "Delhi", id: 90005, name: "South Delhi", lat: 28.5245, lng: 77.2066, pin: 110 },
  { stateId: 33, state: "Tamil Nadu", id: 90006, name: "Chennai", lat: 13.0827, lng: 80.2707, pin: 600 },
  { stateId: 19, state: "West Bengal", id: 90007, name: "Kolkata", lat: 22.5726, lng: 88.3639, pin: 700 },
  { stateId: 9, state: "Uttar Pradesh", id: 90008, name: "Lucknow", lat: 26.8467, lng: 80.9462, pin: 226 },
  { stateId: 24, state: "Gujarat", id: 90009, name: "Ahmedabad", lat: 23.0225, lng: 72.5714, pin: 380 },
  { stateId: 36, state: "Telangana", id: 90010, name: "Hyderabad", lat: 17.385, lng: 78.4867, pin: 500 },
  { stateId: 32, state: "Kerala", id: 90011, name: "Ernakulam", lat: 9.9816, lng: 76.2999, pin: 682 },
  { stateId: 8, state: "Rajasthan", id: 90012, name: "Jaipur", lat: 26.9124, lng: 75.7873, pin: 302 },
  { stateId: 28, state: "Andhra Pradesh", id: 90013, name: "Visakhapatnam", lat: 17.6868, lng: 83.2185, pin: 530 },
];

const STREETS = ["Main Road", "Market Road", "Station Road", "Hospital Road", "Temple Street", "Bazaar Street",
  "Ring Road", "College Road", "Park Road", "Lake View Road", "Old Town Road", "Bus Stand Road"];
const PLACES = ["Ganesh Nagar", "Shanti Colony", "Laxmi Layout", "Sector 4", "Ward 12", "New Extension",
  "Railway Colony", "Teachers Colony", "Green Park", "Sunrise Enclave", "Lakshmi Puram", "Civil Lines"];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoRows(perDistrict = 28, seed = 42) {
  const rand = mulberry32(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const rows: Record<string, unknown>[] = [];
  let n = 1;
  for (const d of DISTRICTS) {
    for (let i = 0; i < perDistrict; i++, n++) {
      // Spread stores over roughly a 12 km circle around the district centre.
      const r = 0.11 * Math.sqrt(rand());
      const theta = rand() * 2 * Math.PI;
      const hasLocation = rand() > 0.05; // a few rows without coordinates, like the real data
      rows.push({
        storeCode: `DEMO${String(n).padStart(5, "0")}`,
        kendraAddress: `Shop ${1 + Math.floor(rand() * 90)}, ${pick(STREETS)}, ${pick(PLACES)}, ${d.name}`,
        pinCode: d.pin * 1000 + 1 + Math.floor(rand() * 98),
        stateId: d.stateId,
        stateName: d.state,
        districtId: d.id,
        districtName: d.name,
        status: 1,
        latitude: hasLocation ? (d.lat + r * Math.cos(theta)).toFixed(6) : "0",
        longitude: hasLocation ? (d.lng + r * Math.sin(theta)).toFixed(6) : "0",
      });
    }
  }
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL("./demo-stores.json", import.meta.url);
  const rows = generateDemoRows();
  writeFileSync(out, JSON.stringify(rows, null, 1) + "\n");
  console.log(`wrote ${rows.length} demo stores to ${fileURLToPath(out)}`);
}
