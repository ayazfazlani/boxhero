import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saasQuery } from "@/lib/saas-db";
import { getSiteUrl } from "@/lib/site-url";
import { richTextToPlainText } from "@/lib/rich-text";
import { PublicStorefront } from "@/components/PublicStorefront";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getStorefrontMetadata(slug: string) {
  const res = await saasQuery<{
    name: string;
    description: string | null;
    seo_title: string | null;
    seo_description: string | null;
    logo_url: string | null;
    banner_url: string | null;
  }>(
    `SELECT COALESCE(fs.name, s.name) AS name,
            fs.description, fs.seo_title, fs.seo_description,
            fs.logo_url, fs.banner_url
     FROM storefronts fs
     JOIN stores s ON s.organization_id = fs.organization_id AND s.id = fs.store_id
     WHERE fs.slug = $1 AND fs.published = true AND fs.public_enabled = true`,
    [slug]
  );
  return res.rows[0] || null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const store = await getStorefrontMetadata(slug);

  if (!store) {
    return {
      title: "Public Store",
      description: "Browse products and place an order.",
    };
  }

  const title = store.seo_title || `${store.name} | Online Store & Catalog`;
  const description =
    store.seo_description ||
    (store.description ? richTextToPlainText(store.description).slice(0, 160) : "") ||
    `Browse verified products, check live branch inventory, and order online from ${store.name}.`;

  const images = store.banner_url ? [store.banner_url] : store.logo_url ? [store.logo_url] : [];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: images.map((url) => ({ url })),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images,
    },
  };
}

export default async function PublicStorePage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const store = await getStorefrontMetadata(slug);
  if (!store) notFound();
  const appUrl = getSiteUrl();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.name,
    description: store.description ? richTextToPlainText(store.description) : undefined,
    image: store.logo_url || store.banner_url || undefined,
    url: `${appUrl}/store/${slug}`,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicStorefront slug={slug} />
    </>
  );
}
