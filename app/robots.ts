import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://lumbral.shop";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login"],
        disallow: [
          "/dashboard",
          "/overview",
          "/catalogo",
          "/menu",
          "/landing",
          "/analytics",
          "/configuraciones",
          "/settings",
          "/support",
          "/onboarding",
          "/reset-password",
          "/preview",
          "/a/g/s",
          "/api/",
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
