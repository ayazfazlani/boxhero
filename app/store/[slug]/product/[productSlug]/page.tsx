import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saasQuery, saasTransaction } from "@/lib/saas-db";
import { getSiteUrl } from "@/lib/site-url";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconPackage, IconPin, IconWhatsApp, IconCheck, IconShoppingBag } from "@/components/icons/PublicIcons";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{
    slug: string;
    productSlug: string;
  }>;
}

interface StoreData {
  id: string;
  name: string;
  store_slug: string;
  category_name: string | null;
  business_category: string | null;
  default_currency: string;
  whatsapp_phone: string;
  storefront_slug: string;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  logo_url: string | null;
  banner_url: string | null;
}

interface VariantData {
  variant_id: string;
  sku: string | null;
  options: Record<string, any>;
  price: number;
  cost: number;
  currency: string;
  quantity: number;
  stock_by_location: Array<{ location_id: number; quantity: number }>;
}

interface ProductData {
  id: string;
  name: string;
  description: string | null;
  brand: string | null;
  category_name: string | null;
  public_slug: string;
  featured_image_url: string | null;
  images: string[];
  seo_title: string | null;
  seo_description: string | null;
  variants: VariantData[];
}

interface LocationData {
  id: string;
  name: string;
  city: string;
  country_code: string;
  address_line: string | null;
}

async function getProductData(storeSlug: string, productSlug: string) {
  const sfRes = await saasQuery<{ organization_id: string; store_id: string }>(
    `SELECT organization_id, store_id FROM storefronts
     WHERE slug = $1 AND published = true AND public_enabled = true`,
    [storeSlug]
  );
  if (!sfRes.rowCount) return null;

  const orgId = Number(sfRes.rows[0].organization_id);
  const storeId = Number(sfRes.rows[0].store_id);

  return saasTransaction(async () => {
    await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [String(orgId)]);

    const storeRes = await saasQuery<StoreData>(
      `SELECT s.id, COALESCE(fs.name, s.name) AS name, s.slug AS store_slug,
              s.category_name, s.business_category, s.default_currency,
              COALESCE(s.settings->>'whatsapp', '') AS whatsapp_phone,
              fs.slug AS storefront_slug,
              fs.description, fs.seo_title, fs.seo_description,
              fs.logo_url, fs.banner_url
       FROM stores s
       JOIN storefronts fs ON fs.organization_id = s.organization_id AND fs.store_id = s.id
       WHERE s.organization_id = $1 AND s.id = $2
         AND fs.published = true AND fs.public_enabled = true`,
      [orgId, storeId]
    );
    if (!storeRes.rowCount) return null;

    const locationsRes = await saasQuery<LocationData>(
      `SELECT l.id, l.name, l.city, l.country_code, l.address_line
       FROM store_locations l
       JOIN storefronts fs ON fs.organization_id = l.organization_id AND fs.store_id = l.store_id
       WHERE l.organization_id = $1 AND l.store_id = $2
         AND fs.published = true AND fs.public_enabled = true
         AND COALESCE(fs.settings->'locationIds', '[]'::jsonb) @> to_jsonb(l.id)
       ORDER BY l.is_default DESC, l.name`,
      [orgId, storeId]
    );

    const isNumericId = /^\d+$/.test(productSlug);
    const imageTable = await saasQuery<{ available: boolean }>(
      "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
    );
    const productImagesSelect = imageTable.rows[0].available
      ? `COALESCE((
           SELECT jsonb_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
           FROM product_images pi
           WHERE pi.organization_id = p.organization_id
             AND pi.store_id = p.store_id AND pi.product_id = p.id
         ), '[]'::jsonb) AS images`
      : "CASE WHEN p.featured_image_url IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(p.featured_image_url) END AS images";
    const prodRes = await saasQuery<any>(
      `SELECT p.id, p.name, COALESCE(p.public_description, p.description) AS description,
              p.brand, p.category_name, p.public_slug, p.featured_image_url,
              ${productImagesSelect},
              p.seo_title, p.seo_description,
              v.id AS variant_id, v.sku, v.options, v.price, v.cost, v.currency,
              COALESCE((
                SELECT sum(ib.quantity)
                FROM inventory_balances ib
                WHERE ib.organization_id = v.organization_id
                  AND ib.store_id = v.store_id
                  AND ib.variant_id = v.id
              ), 0) AS quantity,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('location_id', ib.location_id, 'quantity', ib.quantity))
                FROM inventory_balances ib
                WHERE ib.variant_id = v.id
              ), '[]'::jsonb) AS stock_by_location
       FROM products p
       JOIN product_variants v ON v.organization_id = p.organization_id
         AND v.store_id = p.store_id AND v.product_id = p.id
       WHERE p.organization_id = $1 AND p.store_id = $2
         AND p.status = 'active' AND p.public_published = true
         AND EXISTS (
           SELECT 1 FROM storefronts fs
           WHERE fs.organization_id = p.organization_id AND fs.store_id = p.store_id
             AND fs.published = true AND fs.public_enabled = true
         )
         AND v.active = true
         AND (${isNumericId ? "p.id = $3 OR p.public_slug = $4" : "p.public_slug = $3"})
       ORDER BY v.id`,
      isNumericId ? [orgId, storeId, Number(productSlug), productSlug] : [orgId, storeId, productSlug]
    );

    if (!prodRes.rowCount) return null;

    // Group variants
    const firstRow = prodRes.rows[0];
    const variants: VariantData[] = prodRes.rows.map((r) => ({
      variant_id: String(r.variant_id),
      sku: r.sku,
      options: r.options || {},
      price: Number(r.price),
      cost: Number(r.cost || 0),
      currency: r.currency || storeRes.rows[0].default_currency,
      quantity: Number(r.quantity),
      stock_by_location: Array.isArray(r.stock_by_location) ? r.stock_by_location : [],
    }));

    const product: ProductData = {
      id: String(firstRow.id),
      name: firstRow.name,
      description: firstRow.description,
      brand: firstRow.brand,
      category_name: firstRow.category_name,
      public_slug: firstRow.public_slug,
      featured_image_url: firstRow.featured_image_url,
      images: Array.isArray(firstRow.images)
        ? firstRow.images.filter((image: unknown): image is string => typeof image === "string")
        : firstRow.featured_image_url ? [firstRow.featured_image_url] : [],
      seo_title: firstRow.seo_title,
      seo_description: firstRow.seo_description,
      variants,
    };

    // Related products
    const relatedRes = await saasQuery<any>(
      `SELECT p.id, p.name, p.public_slug, p.featured_image_url, p.category_name,
              min(v.price) AS min_price, min(v.currency) AS currency
       FROM products p
       JOIN product_variants v ON v.product_id = p.id
       WHERE p.organization_id = $1 AND p.store_id = $2
         AND p.status = 'active' AND p.public_published = true AND p.id != $3
         AND EXISTS (
           SELECT 1 FROM storefronts fs
           WHERE fs.organization_id = p.organization_id AND fs.store_id = p.store_id
             AND fs.published = true AND fs.public_enabled = true
         )
       GROUP BY p.id, p.name, p.public_slug, p.featured_image_url, p.category_name
       LIMIT 4`,
      [orgId, storeId, Number(firstRow.id)]
    );

    return {
      store: storeRes.rows[0],
      locations: locationsRes.rows,
      product,
      related: relatedRes.rows,
    };
  });
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const data = await getProductData(slug, productSlug);
  if (!data) {
    return { title: "Product Not Found" };
  }

  const { store, product } = data;
  const title = product.seo_title || `${product.name} | ${store.name}`;
  const description =
    product.seo_description ||
    product.description?.slice(0, 160) ||
    `Order ${product.name} from ${store.name}. Check price, specifications, and instant WhatsApp ordering.`;
  const primaryVariant = product.variants[0];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: product.featured_image_url ? [{ url: product.featured_image_url }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: product.featured_image_url ? [product.featured_image_url] : [],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug, productSlug } = await params;
  const data = await getProductData(slug, productSlug);
  if (!data) notFound();

  const { store, locations, product, related } = data;
  const primaryVariant = product.variants[0] || {
    price: 0,
    currency: store.default_currency || "PKR",
    quantity: 0,
    sku: "",
    options: {},
    stock_by_location: [],
  };

  const totalQuantity = product.variants.reduce((acc, v) => acc + Number(v.quantity), 0);
  const inStock = totalQuantity > 0;
  const isLowStock = totalQuantity > 0 && totalQuantity <= 5;

  const appUrl = getSiteUrl();
  const productUrl = `${appUrl}/store/${store.storefront_slug}/product/${product.public_slug}`;

  // WhatsApp prefilled message
  const whatsappNumber = store.whatsapp_phone?.replace(/[^\d+]/g, "") || "";
  const whatsappText = encodeURIComponent(
    `Hello ${store.name}, I would like to order "${product.name}" (${primaryVariant.currency} ${Number(primaryVariant.price).toLocaleString()}). Details: ${productUrl}`
  );
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${whatsappText}`
    : `https://wa.me/?text=${whatsappText}`;

  // JSON-LD Product Schema
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.featured_image_url || undefined,
    description: product.description || undefined,
    sku: primaryVariant.sku || product.id,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    category: product.category_name || undefined,
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: primaryVariant.currency,
      price: primaryVariant.price,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: {
        "@type": "Organization",
        name: store.name,
      },
    },
  };

  return (
    <div className="public-root-wrapper">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicNavbar />

      <main className="public-container" style={{ padding: "40px 0 80px" }}>
        {/* Breadcrumb */}
        <nav className="public-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span>/</span>
          <Link href="/stores">Stores</Link>
          <span>/</span>
          <Link href={`/store/${store.storefront_slug}`}>{store.name}</Link>
          <span>/</span>
          {product.category_name && (
            <>
              <span>{product.category_name}</span>
              <span>/</span>
            </>
          )}
          <span style={{ color: "#0f172a", fontWeight: 600 }}>{product.name}</span>
        </nav>

        {/* Product Overview Layout */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)", gap: "48px", alignItems: "start", marginBottom: "64px" }}>
          {/* Gallery / Image Display */}
          <div style={{ background: "#ffffff", borderRadius: "4px", border: "1px solid #e2e8f0", padding: "24px", textAlign: "center", boxShadow: "0 2px 8px -2px rgba(0,0,0,0.04)" }}>
            <div style={{ width: "100%", height: "420px", background: "#f8fafc", borderRadius: "4px", overflow: "hidden", display: "grid", placeItems: "center" }}>
              {product.featured_image_url ? (
                <img
                  src={product.featured_image_url}
                  alt={product.name}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              ) : (
                <IconPackage size={64} style={{ color: "#cbd5e1" }} />
              )}
            </div>
            {product.images.length > 1 && (
              <div className="public-product-image-gallery">
                {product.images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={`${image}-${index}`} src={image} alt={`${product.name} ${index + 1}`} />
                ))}
              </div>
            )}
            {product.brand && (
              <p style={{ marginTop: "16px", fontSize: "13px", color: "#64748b" }}>
                Brand: <strong style={{ color: "#0f172a" }}>{product.brand}</strong>
              </p>
            )}
          </div>

          {/* Product Actions & Details */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
              {product.category_name && (
                <span className="blog-badge">{product.category_name}</span>
              )}
              <span className={`stock-tag ${inStock ? (isLowStock ? "low-stock" : "in-stock") : "out-of-stock"}`}>
                {inStock ? (isLowStock ? `Low Stock (${totalQuantity} left)` : `In Stock (${totalQuantity} available)`) : "Out of Stock"}
              </span>
            </div>

            <h1 style={{ fontSize: "32px", fontWeight: 900, color: "#0f172a", letterSpacing: "-0.02em", margin: "0 0 16px" }}>
              {product.name}
            </h1>

            {/* Price Box */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "4px", padding: "18px 24px", marginBottom: "24px", display: "flex", alignItems: "baseline", gap: "12px" }}>
              <strong style={{ fontSize: "34px", fontWeight: 900, color: "#059669" }}>
                {primaryVariant.currency} {Number(primaryVariant.price).toLocaleString()}
              </strong>
              {primaryVariant.sku && (
                <small style={{ color: "#64748b", fontSize: "13px" }}>SKU: {primaryVariant.sku}</small>
              )}
            </div>

            {/* Description Excerpt */}
            {product.description && (
              <div style={{ fontSize: "15px", lineHeight: 1.7, color: "#475569", marginBottom: "28px" }}>
                <p>{product.description}</p>
              </div>
            )}

            {/* Variants options if available */}
            {product.variants.length > 1 && (
              <div style={{ marginBottom: "24px" }}>
                <strong style={{ display: "block", fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b", marginBottom: "8px" }}>
                  Select Option / Variant
                </strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {product.variants.map((v, i) => (
                    <div
                      key={v.variant_id}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "4px",
                        border: i === 0 ? "2px solid #10b981" : "1px solid #cbd5e1",
                        background: i === 0 ? "#ecfdf5" : "#ffffff",
                        fontSize: "13px",
                        fontWeight: 600,
                        color: i === 0 ? "#065f46" : "#334155",
                      }}
                    >
                      {Object.entries(v.options || {}).map(([k, val]) => `${k}: ${val}`).join(", ") || `Option ${i + 1}`}
                      {" - "}
                      <strong>{v.currency} {Number(v.price).toLocaleString()}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Location Stock Breakdown */}
            {locations.length > 0 && (
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "4px", padding: "16px 20px", marginBottom: "28px" }}>
                <h4 style={{ margin: "0 0 10px", fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b" }}>
                  Availability By Location
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {locations.map((loc) => {
                    const stock = primaryVariant.stock_by_location?.find(
                      (b) => String(b.location_id) === String(loc.id)
                    )?.quantity || 0;
                    return (
                      <div key={loc.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                        <span style={{ color: "#334155", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <IconPin size={13} /> {loc.name} ({loc.city})
                        </span>
                        <strong style={{ color: stock > 0 ? "#059669" : "#94a3b8" }}>
                          {stock > 0 ? `${stock} in stock` : "Unavailable"}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Direct Order Actions */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="whatsapp-order-btn"
                style={{ padding: "14px 24px", fontSize: "16px", borderRadius: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
              >
                <IconWhatsApp size={18} /> Order via WhatsApp Directly
              </a>
              <Link
                href={`/store/${store.storefront_slug}`}
                className="public-btn-secondary"
                style={{ padding: "12px 20px", borderRadius: "4px", textAlign: "center" }}
              >
                Browse All Items in {store.name} →
              </Link>
            </div>
          </div>
        </div>

        {/* Store Trust & Seller Profile */}
        <section style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "4px", padding: "32px", marginBottom: "64px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div className="store-avatar" style={{ width: "64px", height: "64px", fontSize: "24px" }}>
                {store.name.charAt(0)}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                    {store.name}
                  </h3>
                  <span className="storefront-status-badge">
                    <IconCheck size={12} /> Verified Merchant
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#64748b" }}>
                  {store.description || "Official verified online store on POS for Shops platform."}
                </p>
              </div>
            </div>
            <Link href={`/store/${store.storefront_slug}`} className="public-btn-primary">
              Visit Storefront
            </Link>
          </div>
        </section>

        {/* Related Products from the same store */}
        {related.length > 0 && (
          <section>
            <div className="public-section-head" style={{ textAlign: "left", margin: "0 0 28px" }}>
              <span className="public-section-badge">More from this store</span>
              <h2 style={{ fontSize: "26px" }}>You Might Also Like</h2>
            </div>
            <div className="storefront-products-grid">
              {related.map((item: any) => (
                <div key={item.id} className="storefront-product-card">
                  <div className="prod-img-box">
                    {item.featured_image_url ? (
                      <img src={item.featured_image_url} alt={item.name} />
                    ) : (
                      <div className="prod-img-fallback">
                        <IconShoppingBag size={24} />
                      </div>
                    )}
                  </div>
                  <div className="prod-card-body">
                    {item.category_name && (
                      <span className="prod-cat">{item.category_name}</span>
                    )}
                    <h3 className="prod-title">{item.name}</h3>
                    <div className="prod-price-row">
                      <strong className="prod-price">
                        {item.currency} {Number(item.min_price).toLocaleString()}
                      </strong>
                    </div>
                    <Link
                      href={`/store/${store.storefront_slug}/product/${item.public_slug || item.id}`}
                      className="public-btn-secondary"
                      style={{ marginTop: "auto", textAlign: "center" }}
                    >
                      View Product
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
