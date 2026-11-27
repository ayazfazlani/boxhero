import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stockify.dev";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/stores", "/store/*", "/blog", "/blog/*", "/pricing", "/privacy", "/terms", "/refund"],
        disallow: ["/saas/", "/api/", "/customers", "/inventory", "/orders", "/reports", "/settings", "/transfers", "/adjustments"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
