import type { MetadataRoute } from "next";
import { listSitemapStoreSlugs } from "@/lib/repositories/seo.repository";

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://lumbral.shop").replace(/\/+$/, "");

/** Rebuilt at most hourly; new stores do not need to appear faster than that */
export const revalidate = 3600;

/**
 * Stores only. Product pages are reached through the links on each store page (and carry their own
 * canonical + structured data), which keeps this file small and cheap to build. If Search Console
 * shows products are slow to index, add chunked product sitemaps with `generateSitemaps`.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE_URL}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  try {
    const slugs = await listSitemapStoreSlugs();
    return [
      ...staticPages,
      ...slugs.map((slug) => ({
        url: `${BASE_URL}/${slug}`,
        changeFrequency: "daily" as const,
        priority: 0.8,
      })),
    ];
  } catch (error) {
    // Database unreachable (e.g. at build time): serve the static pages rather than failing
    console.error("[sitemap] could not list stores:", error);
    return staticPages;
  }
}
