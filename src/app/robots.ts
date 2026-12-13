import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { sitemapIds } from "@/lib/sitemaps";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const ids = await sitemapIds();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account", "/admin", "/auth/", "/search", "/near"] },
    sitemap: ids.map((id) => `${env.siteUrl}/sitemap/${id}.xml`),
  };
}
