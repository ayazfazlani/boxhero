import type { Metadata } from "next";
import Link from "next/link";
import { saasQuery } from "@/lib/saas-db";
import { getStoreDirectoryRobots } from "@/lib/store-directory-seo";
import { getSiteUrl } from "@/lib/site-url";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconPin } from "@/components/icons/PublicIcons";

export const dynamic = "force-dynamic";

const baseMetadata: Metadata = {
  title: "Public Stores Directory — Browse Retail & Boutique Stores | POS for Shops",
  description: "Browse verified retail shops, fashion boutiques, mobile stores, and pharmacies powered by POS for Shops. Explore live online catalogs and place orders.",
  openGraph: {
    title: "Public Stores Directory | POS for Shops",
    description: "Discover local stores, clothing boutiques, and electronics shops powered by POS for Shops.",
    url: `${getSiteUrl()}/stores`,
  },
};

type StoresSearchParams = {
  category?: string | string[];
  city?: string | string[];
  q?: string | string[];
};

function firstSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<StoresSearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  return {
    ...baseMetadata,
    ...getStoreDirectoryRobots(params),
  };
}

interface PublicStoreCard {
  id: number;
  name: string;
  slug: string;
  business_category: string;
  category_name: string | null;
  default_currency: string;
  city: string | null;
  logo_url: string | null;
  banner_url: string | null;
  description: string | null;
  product_count: number;
  location_count: number;
}

export default async function StoresDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<StoresSearchParams>;
}) {
  const search = await searchParams;
  const category = firstSearchParam(search.category);
  const city = firstSearchParam(search.city);
  const q = firstSearchParam(search.q);

  let query = `
    SELECT s.id, s.name, s.business_category, s.category_name, s.default_currency,
           fs.slug, fs.logo_url, fs.banner_url, fs.description,
           COALESCE((SELECT count(*) FROM products p WHERE p.store_id = s.id AND p.public_published = true), 0)::int as product_count,
           COALESCE((SELECT count(*) FROM store_locations l WHERE l.store_id = s.id), 1)::int as location_count,
           (SELECT city FROM store_locations l WHERE l.store_id = s.id AND l.is_default = true LIMIT 1) as city
    FROM stores s
    JOIN storefronts fs ON fs.store_id = s.id
    WHERE fs.published = true AND fs.public_enabled = true
  `;
  const params: any[] = [];

  if (category && category !== "all") {
    params.push(category);
    query += ` AND s.business_category = $${params.length}`;
  }

  if (city) {
    params.push(`%${city}%`);
    query += ` AND EXISTS (SELECT 1 FROM store_locations l WHERE l.store_id = s.id AND l.city ILIKE $${params.length})`;
  }

  if (q) {
    params.push(`%${q}%`);
    query += ` AND (s.name ILIKE $${params.length} OR fs.description ILIKE $${params.length})`;
  }

  query += ` ORDER BY product_count DESC, s.name ASC`;

  let stores: PublicStoreCard[] = [];
  try {
    const res = await saasQuery<PublicStoreCard>(query, params);
    stores = res.rows;
  } catch (err) {
    console.error("Failed to load stores directory:", err);
  }

  // Get distinct cities
  let cities: string[] = [];
  try {
    const citiesRes = await saasQuery<{ city: string }>(`
      SELECT DISTINCT l.city
      FROM store_locations l
      JOIN storefronts fs
        ON fs.organization_id = l.organization_id AND fs.store_id = l.store_id
      WHERE l.city IS NOT NULL AND l.city != ''
        AND fs.published = true
        AND fs.public_enabled = true
        AND COALESCE(fs.settings->'locationIds', '[]'::jsonb) @> to_jsonb(l.id)
      ORDER BY l.city
    `);
    cities = citiesRes.rows.map((r) => r.city);
  } catch {}

  const categories = [
    { key: "all", label: "All Categories" },
    { key: "general_retail", label: "General Retail" },
    { key: "clothing", label: "Clothing & Fashion" },
    { key: "electronics", label: "Electronics" },
    { key: "mobile", label: "Mobile & Tech" },
    { key: "pharmacy", label: "Pharmacy" },
    { key: "hotel", label: "Hospitality" },
  ];

  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">Verified Tenant Network</span>
            <h1>Public Stores Directory</h1>
            <p>Discover shops and businesses powered by POS for Shops. Browse their live catalogs and contact stores about products.</p>
          </div>

          {/* Filters Bar */}
          <div className="public-stores-filter-bar">
            {/* Search Input */}
            <form method="GET" action="/stores" className="public-stores-search-form">
              <input
                type="search"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search store by name or keyword..."
                className="public-search-input"
              />
              {category && <input type="hidden" name="category" value={category} />}
              {city && <input type="hidden" name="city" value={city} />}
              <button type="submit" className="public-btn-primary small">Search</button>
            </form>

            {/* City Dropdown Filter */}
            {cities.length > 0 && (
              <div className="public-city-filter">
                <Link
                  href={`/stores${category ? `?category=${category}` : ""}`}
                  className={`city-pill ${!city ? "active" : ""}`}
                >
                  All Cities
                </Link>
                {cities.map((c) => (
                  <Link
                    key={c}
                    href={`/stores?city=${encodeURIComponent(c)}${category ? `&category=${category}` : ""}`}
                    className={`city-pill ${city === c ? "active" : ""}`}
                  >
                    <IconPin size={12} /> {c}
                  </Link>
                ))}
              </div>
            )}

            {/* Category Pills */}
            <div className="public-cat-pills">
              {categories.map((cat) => {
                const isActive = (!category && cat.key === "all") || category === cat.key;
                return (
                  <Link
                    key={cat.key}
                    href={`/stores?category=${cat.key}${city ? `&city=${city}` : ""}${q ? `&q=${q}` : ""}`}
                    className={`cat-pill ${isActive ? "active" : ""}`}
                  >
                    {cat.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Stores Grid */}
          {stores.length === 0 ? (
            <div className="public-empty-box">
              <h3>No stores match your search</h3>
              <p>Try selecting another category, clearing your city filter, or search for another term.</p>
              <Link href="/stores" className="public-btn-secondary">Reset all filters</Link>
            </div>
          ) : (
            <div className="public-stores-grid">
              {stores.map((store) => (
                <article key={store.id} className="public-store-card">
                  <div className="public-store-card-banner">
                    {store.banner_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={store.banner_url} alt="" />
                    ) : (
                      <span aria-hidden="true" />
                    )}
                  </div>
                  <div className="store-card-header">
                    <div className="store-avatar">
                      {store.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={store.logo_url} alt="" />
                      ) : store.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="store-meta">
                      <h3>{store.name}</h3>
                      <span className="store-cat-badge">
                        {store.city ? `${store.city} · ` : ""}{store.category_name || store.business_category}
                      </span>
                    </div>
                  </div>
                  <p className="store-desc">
                    {store.description || "Browse live products, check in-store stock, and order directly online."}
                  </p>
                  <div className="store-card-footer">
                    <span className="store-items-count">
                      <strong>{store.product_count}</strong> products online
                    </span>
                    <Link href={`/store/${store.slug}`} className="public-store-btn">
                      Visit Store →
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}
