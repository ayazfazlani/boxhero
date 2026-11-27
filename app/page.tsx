import type { Metadata } from "next";
import { saasQuery } from "@/lib/saas-db";
import { PublicLandingPage, type FeaturedStore, type FeaturedPost } from "@/components/PublicLandingPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "POS for Shops — Modern Retail POS & Multi-Store Inventory Management Software",
  description: "All-in-one cloud POS and multi-location inventory system for retail shops. Fast barcode billing, stock transfers, customer webshops with WhatsApp orders, and real-time profit analytics.",
  keywords: ["POS for Shops", "POS system", "inventory management", "retail POS", "small business billing", "multi-store inventory", "WhatsApp ordering storefront"],
  openGraph: {
    title: "POS for Shops — Modern Retail POS & Inventory Software",
    description: "Replace clunky registers and spreadsheets with POS for Shops. High-speed billing, real-time inventory, and instant online storefronts.",
    type: "website",
    url: "https://stockify.jamitrading.com",
    siteName: "POS for Shops",
  },
  twitter: {
    card: "summary_large_image",
    title: "POS for Shops — Modern Retail POS & Multi-Store Inventory",
    description: "Cloud POS, multi-location inventory tracking, and custom webshops for modern retail shops.",
  },
  alternates: {
    canonical: "https://stockify.jamitrading.com",
  },
};

export default async function HomePage() {
  let featuredStores: FeaturedStore[] = [];
  let featuredPosts: FeaturedPost[] = [];

  try {
    const storesResult = await saasQuery<FeaturedStore>(`
      SELECT s.id, s.name, s.business_category, s.default_currency, fs.slug, fs.logo_url, fs.description,
             COALESCE((SELECT count(*) FROM products p WHERE p.store_id = s.id AND p.public_published = true), 0)::int as product_count,
             (SELECT city FROM store_locations l WHERE l.store_id = s.id AND l.is_default = true LIMIT 1) as city
      FROM stores s
      JOIN storefronts fs ON fs.store_id = s.id
      WHERE fs.published = true
      ORDER BY product_count DESC, s.id ASC
      LIMIT 8;
    `);
    featuredStores = storesResult.rows;
  } catch (err) {
    console.error("Failed to load featured stores for landing page:", err);
  }

  try {
    const postsResult = await saasQuery<FeaturedPost>(`
      SELECT id, title, slug, excerpt, featured_image, locale, views_count
      FROM blog_posts
      WHERE status = 'published'
      ORDER BY views_count DESC, id ASC
      LIMIT 3;
    `);
    featuredPosts = postsResult.rows;
  } catch (err) {
    console.error("Failed to load featured blog posts for landing page:", err);
  }

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "POS for Shops",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "All (Web, iOS, Android, Windows, macOS)",
    "description": "Cloud POS, multi-location inventory tracking, and turnkey online storefronts with WhatsApp ordering.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock",
    },
    "publisher": {
      "@type": "Organization",
      "name": "POS for Shops Inc.",
      "url": "https://stockify.jamitrading.com",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <PublicLandingPage featuredStores={featuredStores} featuredPosts={featuredPosts} />
    </>
  );
}
