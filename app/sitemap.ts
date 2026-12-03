import type { MetadataRoute } from "next";
import { saasQuery } from "@/lib/saas-db";
import { blogIndexPath, blogPostPath, normalizeBlogLocale } from "@/lib/blog-paths";
import { availableLocales } from "@/lib/locales";
import { publicFeatures } from "@/lib/public-features";
import { publicTools } from "@/lib/public-tools";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();

  // Static marketing routes
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}`,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/stores`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/pricing`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/tools`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...publicTools.map((tool) => ({
      url: `${baseUrl}/tools/${tool.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...publicFeatures.map((feature) => ({
      url: `${baseUrl}/features/${feature.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...availableLocales.map((locale) => ({
      url: `${baseUrl}${blogIndexPath(locale.code)}`,
      lastModified: new Date(),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    {
      url: `${baseUrl}/privacy`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/refund`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  try {
    // 1. Published Blogs — keep old SEO paths: /{locale}/blog/{slug}
    const blogsRes = await saasQuery<{ slug: string; locale: string; updated_at: string }>(
      `SELECT slug, locale, updated_at FROM blog_posts WHERE status = 'published' AND published_at IS NOT NULL ORDER BY published_at DESC`
    );
    const blogRoutes: MetadataRoute.Sitemap = blogsRes.rows.map((post) => ({
      url: `${baseUrl}${blogPostPath(normalizeBlogLocale(post.locale), post.slug)}`,
      lastModified: post.updated_at ? new Date(post.updated_at) : undefined,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    // 2. Published Stores
    const storesRes = await saasQuery<{ slug: string; updated_at: string }>(
      `SELECT slug, updated_at FROM storefronts
       WHERE published = true AND public_enabled = true
       ORDER BY updated_at DESC`
    );
    const storeRoutes: MetadataRoute.Sitemap = storesRes.rows.map((store) => ({
      url: `${baseUrl}/store/${store.slug}`,
      lastModified: store.updated_at ? new Date(store.updated_at) : undefined,
      changeFrequency: "daily",
      priority: 0.8,
    }));

    // 3. Published Products
    const productsRes = await saasQuery<{
      store_slug: string;
      product_slug: string;
      product_id: string;
      updated_at: string;
    }>(
      `SELECT fs.slug AS store_slug, p.public_slug AS product_slug, p.id AS product_id, p.updated_at
       FROM products p
       JOIN storefronts fs ON fs.organization_id = p.organization_id AND fs.store_id = p.store_id
       WHERE fs.published = true AND fs.public_enabled = true
         AND p.public_published = true AND p.status = 'active'
       ORDER BY p.updated_at DESC`
    );
    const productRoutes: MetadataRoute.Sitemap = productsRes.rows.map((prod) => ({
      url: `${baseUrl}/store/${prod.store_slug}/product/${prod.product_slug || prod.product_id}`,
      lastModified: prod.updated_at ? new Date(prod.updated_at) : undefined,
      changeFrequency: "weekly",
      priority: 0.6,
    }));

    return [...staticRoutes, ...blogRoutes, ...storeRoutes, ...productRoutes];
  } catch (err) {
    console.error("[sitemap.xml generation error]", err);
    return staticRoutes;
  }
}
