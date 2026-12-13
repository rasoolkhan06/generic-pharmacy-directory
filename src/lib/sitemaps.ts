import { getStats } from "@/lib/data";

/** Stores per sitemap file. Google allows 50,000; smaller files are quicker to build and to fetch. */
export const STORES_PER_SITEMAP = 5000;

/** Sitemap 0 holds the static, state and district pages; 1..n hold stores. */
export async function sitemapIds() {
  const { stores } = await getStats();
  const storeFiles = Math.max(1, Math.ceil(stores / STORES_PER_SITEMAP));
  return Array.from({ length: storeFiles + 1 }, (_, id) => id);
}
