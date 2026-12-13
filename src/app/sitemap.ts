import type { MetadataRoute } from "next";
import { getDistrictPaths, getStates, getStoreSlugsPage } from "@/lib/data";
import { env } from "@/lib/env";
import { STORES_PER_SITEMAP, sitemapIds } from "@/lib/sitemaps";

// PostgREST returns at most 1,000 rows per request, so each store sitemap is read in pages.
const PAGE = 1000;

export async function generateSitemaps() {
  return (await sitemapIds()).map((id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const id = Number(await props.id);
  const url = (path: string) => `${env.siteUrl}${path}`;

  if (id === 0) {
    const [states, districts] = await Promise.all([getStates(), getDistrictPaths()]);
    return [
      { url: url("/"), changeFrequency: "weekly", priority: 1 },
      { url: url("/states"), changeFrequency: "monthly", priority: 0.8 },
      { url: url("/about"), changeFrequency: "yearly", priority: 0.3 },
      ...states.map((s) => ({ url: url(`/state/${s.slug}`), changeFrequency: "monthly" as const, priority: 0.7 })),
      ...districts.map((d) => ({
        url: url(`/state/${d.state_slug}/${d.slug}`),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })),
    ];
  }

  const firstPage = ((id - 1) * STORES_PER_SITEMAP) / PAGE;
  const pages = await Promise.all(
    Array.from({ length: STORES_PER_SITEMAP / PAGE }, (_, i) => getStoreSlugsPage(firstPage + i, PAGE)),
  );
  return pages.flat().map((s) => ({
    url: url(`/store/${s.slug}`),
    lastModified: s.updated_at,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));
}
