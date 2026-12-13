const number = new Intl.NumberFormat("en-IN");

export const formatCount = (n: number) => number.format(n);

export function formatKm(km: number) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** Kendras have no names of their own, so a store is titled by its district. */
export function storeTitle(store: { district_name: string }) {
  return `Jan Aushadhi Kendra, ${store.district_name}`;
}

export function formatDate(iso: string | null) {
  if (!iso) return "not yet";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(
    new Date(iso),
  );
}

export function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Search input: a six-digit PIN, or free text. */
export function isPin(q: string) {
  return /^[1-9][0-9]{5}$/.test(q.trim());
}
