import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/stores", "/store/*", "/blog", "/blog/*", "/*/blog", "/*/blog/*", "/pricing", "/privacy", "/terms", "/refund"],
        disallow: ["/app/", "/login", "/register", "/verify", "/platform-admin", "/saas/", "/api/", "/customers", "/inventory", "/orders", "/reports", "/settings", "/transfers", "/adjustments"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
