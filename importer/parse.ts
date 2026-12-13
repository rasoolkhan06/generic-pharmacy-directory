import { z } from "zod";

/**
 * One row as the store locator returns it. Only the fields we keep are listed:
 * the operator's name and mobile number are personal data and are never read.
 */
const SourceRow = z.object({
  storeCode: z.string(),
  kendraAddress: z.string().nullish(),
  pinCode: z.union([z.number(), z.string()]).nullish(),
  stateId: z.coerce.number().int().positive(),
  stateName: z.string().min(1),
  districtId: z.coerce.number().int().positive(),
  districtName: z.string().min(1),
  status: z.coerce.number().nullish(),
  latitude: z.union([z.number(), z.string()]).nullish(),
  longitude: z.union([z.number(), z.string()]).nullish(),
});

export type ParsedStore = {
  storeCode: string;
  slug: string;
  address: string;
  pinCode: string | null;
  stateId: number;
  stateName: string;
  stateSlug: string;
  districtId: number;
  districtName: string;
  districtSlug: string;
  lat: number | null;
  lng: number | null;
};

export type RejectReason = "invalid_row" | "bad_store_code" | "missing_address" | "duplicate" | "not_active";

export type ParseResult = {
  stores: ParsedStore[];
  rejected: { index: number; reason: RejectReason; storeCode?: string }[];
};

// India's bounding box, generously padded. Anything outside it is a typo or a swapped pair.
const LAT_RANGE = [6, 37.6] as const;
const LNG_RANGE = [68, 97.5] as const;

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function toPin(value: number | string | null | undefined): string | null {
  const pin = String(value ?? "").trim();
  return /^[1-9][0-9]{5}$/.test(pin) ? pin : null;
}

function toCoord(value: number | string | null | undefined, [min, max]: readonly [number, number]): number | null {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** Validate and normalise raw source rows. Never throws: bad rows are counted, not fatal. */
export function parseRows(rows: unknown[]): ParseResult {
  const stores: ParsedStore[] = [];
  const rejected: ParseResult["rejected"] = [];
  const seen = new Set<string>();

  rows.forEach((raw, index) => {
    const parsed = SourceRow.safeParse(raw);
    if (!parsed.success) {
      rejected.push({ index, reason: "invalid_row" });
      return;
    }
    const row = parsed.data;
    const storeCode = row.storeCode.trim().toUpperCase();

    if (!/^[A-Z0-9]{4,20}$/.test(storeCode)) {
      rejected.push({ index, reason: "bad_store_code", storeCode });
      return;
    }
    // The official locator only lists rows with status 1; anything else is not an open store.
    if (row.status !== 1) {
      rejected.push({ index, reason: "not_active", storeCode });
      return;
    }
    const address = cleanText(row.kendraAddress).slice(0, 500);
    if (!address) {
      rejected.push({ index, reason: "missing_address", storeCode });
      return;
    }
    if (seen.has(storeCode)) {
      rejected.push({ index, reason: "duplicate", storeCode });
      return;
    }
    seen.add(storeCode);

    const lat = toCoord(row.latitude, LAT_RANGE);
    const lng = toCoord(row.longitude, LNG_RANGE);
    const stateName = cleanText(row.stateName);
    const districtName = cleanText(row.districtName);

    stores.push({
      storeCode,
      slug: storeCode.toLowerCase(),
      address,
      pinCode: toPin(row.pinCode),
      stateId: row.stateId,
      stateName,
      stateSlug: slugify(stateName),
      districtId: row.districtId,
      districtName,
      districtSlug: slugify(districtName),
      // Keep a location only when both halves are valid.
      lat: lat !== null && lng !== null ? lat : null,
      lng: lat !== null && lng !== null ? lng : null,
    });
  });

  return { stores, rejected };
}
