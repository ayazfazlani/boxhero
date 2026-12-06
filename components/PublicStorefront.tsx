"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  IconCart,
  IconStore,
  IconWhatsApp,
  IconPin,
  IconClose,
  IconTrash,
  IconCheckCircle,
  IconPackage,
  IconSearch,
} from "@/components/icons/PublicIcons";

interface StockLocationBalance {
  location_id: number | string;
  quantity: number | string;
}

export interface PublicVariant {
  product_id: string;
  name: string;
  description: string | null;
  brand: string | null;
  category_name: string | null;
  public_slug: string | null;
  featured_image_url: string | null;
  images: string[];
  seo_title: string | null;
  seo_description: string | null;
  variant_id: string;
  sku: string | null;
  options: Record<string, string>;
  price: string;
  currency: string;
  quantity: string | number;
  stock_by_location?: StockLocationBalance[];
}

export interface PublicLocation {
  id: string | number;
  name: string;
  city: string | null;
  country_code: string;
  address_line?: string | null;
  area?: string | null;
  province?: string | null;
}

export interface PublicStoreData {
  store: {
    id: number;
    name: string;
    store_slug?: string;
    storefront_slug?: string;
    category_name: string;
    business_category: string;
    default_currency: string;
    whatsapp_phone?: string;
    description: string | null;
    seo_title: string | null;
    seo_description: string | null;
    logo_url: string | null;
    banner_url: string | null;
    social_links?: Record<string, string> | null;
  };
  locations: PublicLocation[];
  products: PublicVariant[];
}

export function PublicStorefront({ slug }: { slug: string }) {
  const [data, setData] = useState<PublicStoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedLocationId, setSelectedLocationId] = useState<string>("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "name">("featured");

  // Cart & Checkout state
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [checkoutLocationId, setCheckoutLocationId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState<string | null>(null);

  // Quick View Modal
  const [quickViewProduct, setQuickViewProduct] = useState<PublicVariant | null>(null);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/saas/public-store/${encodeURIComponent(slug)}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load this store.");
        setData(result as PublicStoreData);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Could not load this store.");
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  useEffect(() => {
    if (data?.locations.length && !checkoutLocationId) {
      setCheckoutLocationId(String(data.locations[0].id));
    }
  }, [data, checkoutLocationId]);

  useEffect(() => {
    if (!data) return;
    document.title = data.store.seo_title || `${data.store.name} — Online Store`;
    const metaDescription = document.querySelector('meta[name="description"]') ?? document.createElement("meta");
    metaDescription.setAttribute("name", "description");
    metaDescription.setAttribute("content", data.store.seo_description || data.store.description?.replace(/<[^>]*>/g, "").slice(0, 160) || `Shop online at ${data.store.name}.`);
    if (!metaDescription.parentElement) document.head.appendChild(metaDescription);
  }, [data]);

  // Distinct categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of data?.products ?? []) {
      if (p.category_name) set.add(p.category_name);
    }
    return [...set].sort();
  }, [data?.products]);

  // Group products by product_id so multi-variants can be toggled
  const groupedProducts = useMemo(() => {
    const map = new Map<string, { main: PublicVariant; variants: PublicVariant[] }>();
    for (const item of data?.products ?? []) {
      const pid = item.product_id;
      if (!map.has(pid)) {
        map.set(pid, { main: item, variants: [item] });
      } else {
        map.get(pid)?.variants.push(item);
      }
    }
    return [...map.values()];
  }, [data?.products]);

  // Filtered & Sorted products
  const filteredProducts = useMemo(() => {
    return groupedProducts.filter(({ main, variants }) => {
      // 1. Search
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesName = main.name.toLowerCase().includes(query);
        const matchesBrand = Boolean(main.brand?.toLowerCase().includes(query));
        const matchesSku = variants.some((v) => Boolean(v.sku?.toLowerCase().includes(query)));
        const matchesDesc = Boolean(main.description?.toLowerCase().includes(query));
        if (!matchesName && !matchesBrand && !matchesSku && !matchesDesc) return false;
      }

      // 2. Category
      if (selectedCategory !== "all" && main.category_name !== selectedCategory) {
        return false;
      }

      // 3. Location inventory check
      if (selectedLocationId !== "all") {
        const hasStockAtLoc = variants.some((v) => {
          if (!v.stock_by_location) return Number(v.quantity) > 0;
          const locBal = v.stock_by_location.find((b) => String(b.location_id) === selectedLocationId);
          return locBal ? Number(locBal.quantity) > 0 : false;
        });
        if (!hasStockAtLoc) return false;
      }

      // 4. In-Stock Only
      if (inStockOnly) {
        const totalStock = variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0);
        if (totalStock <= 0) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "price-asc") return Number(a.main.price) - Number(b.main.price);
      if (sortBy === "price-desc") return Number(b.main.price) - Number(a.main.price);
      if (sortBy === "name") return a.main.name.localeCompare(b.main.name);
      return 0;
    });
  }, [groupedProducts, search, selectedCategory, selectedLocationId, inStockOnly, sortBy]);

  // Cart calculations
  const cartItems = useMemo(() => {
    const list: Array<{ variant: PublicVariant; quantity: number }> = [];
    for (const p of data?.products ?? []) {
      const q = cart[p.variant_id];
      if (q && q > 0) {
        list.push({ variant: p, quantity: q });
      }
    }
    return list;
  }, [data?.products, cart]);

  const cartTotal = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + Number(item.variant.price) * item.quantity, 0);
  }, [cartItems]);

  const cartCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  function addToCart(variant: PublicVariant, quantity = 1) {
    setCart((prev) => {
      const current = prev[variant.variant_id] || 0;
      const available = Number(variant.quantity);
      const next = Math.min(current + quantity, available > 0 ? available : current + quantity);
      return { ...prev, [variant.variant_id]: next };
    });
    setCartDrawerOpen(true);
  }

  function updateQuantity(variantId: string, quantity: number, maxAvailable: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (quantity <= 0) {
        delete next[variantId];
      } else {
        next[variantId] = Math.min(quantity, maxAvailable);
      }
      return next;
    });
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkoutLocationId || cartItems.length === 0) return;
    setCheckoutBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/saas/public-store/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: customerName,
          email: customerEmail,
          phone: customerPhone,
          locationId: checkoutLocationId,
          items: cartItems.map((item) => ({
            variantId: Number(item.variant.variant_id),
            quantity: item.quantity,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not place order.");
      setOrderConfirmation(`Order #${result.orderNumber} placed successfully! The store has been notified.`);
      setCart({});
      setCustomerName("");
      setCustomerEmail("");
      setCustomerPhone("");
      setCustomerAddress("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place order.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  function getWhatsAppUrl(product: PublicVariant) {
    const rawPhone = data?.store.whatsapp_phone || "";
    const cleanPhone = rawPhone.replace(/[^0-9]/g, "");
    const storeUrl = typeof window !== "undefined" ? window.location.href : `/store/${slug}`;
    const text = `Hello! I would like to order "${product.name}" from your store (${storeUrl}). Price: ${product.currency} ${Number(product.price).toLocaleString()}. Are you available?`;
    return cleanPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  }

  if (loading) {
    return (
      <div className="public-store-loading">
        <div className="public-spinner" />
        <p>Loading storefront…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="public-store-error-page">
        <div className="public-container max-w-lg text-center">
          <div className="error-icon"><IconStore size={48} /></div>
          <h2>Store Not Found</h2>
          <p>{error || "This store is currently not published or does not exist."}</p>
          <Link href="/stores" className="public-btn-primary">Browse Active Stores</Link>
        </div>
      </div>
    );
  }

  const { store, locations } = data;
  const currency = store.default_currency || "PKR";
  const socialLinkLabels: Record<string, string> = {
    website: "Website",
    instagram: "Instagram",
    facebook: "Facebook",
    tiktok: "TikTok",
    youtube: "YouTube",
    x: "X",
    linkedin: "LinkedIn",
    pinterest: "Pinterest",
    snapchat: "Snapchat",
  };
  const socialLinks = Object.entries(store.social_links ?? {}).flatMap(([network, url]) => {
    if (!socialLinkLabels[network] || typeof url !== "string") return [];
    try {
      const parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) return [];
      return [{ network, label: socialLinkLabels[network], url: parsedUrl.toString() }];
    } catch {
      return [];
    }
  });

  // JSON-LD LocalBusiness Schema
  const storeSchema = {
    "@context": "https://schema.org",
    "@type": "Store",
    "name": store.name,
    "description": store.description || `Online store for ${store.name}`,
    "currenciesAccepted": store.default_currency,
    "paymentAccepted": "Cash on Delivery, Direct Payment",
    "url": typeof window !== "undefined" ? window.location.href : `/store/${slug}`,
    "address": locations[0] ? {
      "@type": "PostalAddress",
      "addressLocality": locations[0].city || "",
      "addressRegion": locations[0].province || "",
      "streetAddress": locations[0].address_line || "",
      "addressCountry": locations[0].country_code,
    } : undefined,
  };

  return (
    <div className="public-storefront-wrapper">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeSchema) }}
      />

      {/* Top Banner Navigation Bar */}
      <header className="public-storefront-topbar">
        <div className="storefront-topbar-inner">
          <Link href="/stores" className="back-to-directory">
            ← Stores Directory
          </Link>
          <div className="storefront-topbar-actions">
            {store.whatsapp_phone && (
              <a
                href={`https://api.whatsapp.com/send?phone=${store.whatsapp_phone.replace(/[^0-9]/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="store-whatsapp-btn"
              >
                <IconWhatsApp size={15} /> WhatsApp Store
              </a>
            )}
            <button
              type="button"
              className="storefront-cart-trigger"
              onClick={() => setCartDrawerOpen(true)}
              aria-label="Open Shopping Cart"
            >
              <IconCart size={16} /> Cart
              {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Header Banner */}
      <section className="storefront-hero">
        <div
          className="storefront-cover"
          style={{
            backgroundImage: store.banner_url ? `url(${store.banner_url})` : "linear-gradient(135deg, #1b4d32 0%, #2f6b47 100%)",
          }}
        >
          <div className="storefront-cover-overlay" />
        </div>

        <div className="storefront-hero-card">
          <div className="storefront-avatar">
            {store.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logo_url} alt={store.name} />
            ) : (
              <span>{store.name.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="storefront-info">
            <div className="storefront-title-row">
              <h1>{store.name}</h1>
              <span className="storefront-status-badge">
                <span className="mockup-online-dot" /> Open & Accepting Orders
              </span>
            </div>
            <div className="storefront-meta-tags">
              <span className="meta-tag">{store.category_name || store.business_category}</span>
              <span className="meta-tag">Currency: {currency}</span>
              {locations.length > 0 && (
                <span className="meta-tag">
                  <IconPin size={13} /> {locations.map((l) => [l.city, l.name].filter(Boolean).join(" · ")).join(", ")}
                </span>
              )}
            </div>
            {store.description && (
              <div
                className="storefront-description"
                dangerouslySetInnerHTML={{ __html: store.description }}
              />
            )}
            {socialLinks.length > 0 && (
              <nav className="storefront-social-links" aria-label="Store website and social media">
                {socialLinks.map((link) => (
                  <a key={link.network} href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.label}
                  </a>
                ))}
              </nav>
            )}
          </div>
        </div>
      </section>

      {/* Main Store Content */}
      <main className="public-container storefront-body">
        {/* Controls Toolbar: Search, Location Filter, Categories, Sort */}
        <div className="storefront-toolbar">
          <div className="toolbar-search-row">
            <div className="storefront-search-box">
              <input
                type="search"
                placeholder="Search products in this store..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="public-search-input"
              />
            </div>

            {/* Location Selector */}
            {locations.length > 1 && (
              <div className="toolbar-location-picker">
                <label>Branch / Pickup Location:</label>
                <select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                >
                  <option value="all">All Locations ({locations.length})</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={String(loc.id)}>
                      {loc.name} {loc.city ? `(${loc.city})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Sort & In-stock Filter */}
            <div className="toolbar-sort-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                In Stock Only
              </label>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="storefront-sort-select"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name">Name: A to Z</option>
              </select>
            </div>
          </div>

          {/* Category Tabs */}
          {categories.length > 0 && (
            <div className="storefront-cat-tabs">
              <button
                type="button"
                className={`cat-tab-btn ${selectedCategory === "all" ? "active" : ""}`}
                onClick={() => setSelectedCategory("all")}
              >
                All Products ({data.products.length})
              </button>
              {categories.map((cat) => {
                const count = data.products.filter((p) => p.category_name === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-tab-btn ${selectedCategory === cat ? "active" : ""}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="public-empty-box">
            <h3>No products found</h3>
            <p>Try adjusting your search terms or clearing the in-stock / category filter.</p>
            <button
              type="button"
              className="public-btn-secondary"
              onClick={() => {
                setSearch("");
                setSelectedCategory("all");
                setInStockOnly(false);
                setSelectedLocationId("all");
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="storefront-products-grid">
            {filteredProducts.map(({ main, variants }) => {
              const totalStock = variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0);
              const minPrice = Math.min(...variants.map((v) => Number(v.price)));
              const hasMultipleVariants = variants.length > 1;

              return (
                <article key={main.product_id} className="storefront-product-card">
                  {/* Product Image */}
                  <div className="prod-img-box" onClick={() => setQuickViewProduct(main)}>
                    {main.featured_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={main.featured_image_url} alt={main.name} />
                    ) : (
                      <div className="prod-img-fallback">
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#a4b3a8" strokeWidth="1.5">
                          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                          <circle cx="8.5" cy="8.5" r="1.5" />
                          <polyline points="21 15 16 10 5 21" />
                        </svg>
                      </div>
                    )}
                    {totalStock <= 0 ? (
                      <span className="stock-tag out-of-stock">Out of stock</span>
                    ) : totalStock <= 3 ? (
                      <span className="stock-tag low-stock">Only {totalStock} left</span>
                    ) : (
                      <span className="stock-tag in-stock">In stock</span>
                    )}
                  </div>

                  {/* Card Content */}
                  <div className="prod-card-body">
                    <div className="prod-meta">
                      {main.brand && <span className="prod-brand">{main.brand}</span>}
                      {main.category_name && <span className="prod-cat">{main.category_name}</span>}
                    </div>

                    <h3 className="prod-title" onClick={() => setQuickViewProduct(main)}>
                      {main.name}
                    </h3>

                    {main.description && (
                      <p className="prod-excerpt">
                        {main.description.replace(/<[^>]*>/g, "").slice(0, 80)}…
                      </p>
                    )}

                    {/* Variant tags */}
                    {hasMultipleVariants && (
                      <div className="prod-variant-tags">
                        <span>{variants.length} options available</span>
                      </div>
                    )}

                    {/* Price & Action Row */}
                    <div className="prod-price-row">
                      <div className="prod-price">
                        {hasMultipleVariants && <small>From </small>}
                        <strong>{currency} {minPrice.toLocaleString()}</strong>
                      </div>
                    </div>

                    <div className="prod-actions-row">
                      <a
                        href={getWhatsAppUrl(main)}
                        target="_blank"
                        rel="noreferrer"
                        className="whatsapp-order-btn"
                        title="Order this item on WhatsApp"
                      >
                        <IconWhatsApp size={13} /> WhatsApp
                      </a>
                      <button
                        type="button"
                        className="storefront-add-btn"
                        disabled={totalStock <= 0}
                        onClick={() => {
                          if (hasMultipleVariants) {
                            setQuickViewProduct(main);
                          } else {
                            addToCart(main, 1);
                          }
                        }}
                      >
                        {hasMultipleVariants ? "Select Options" : "Add to Cart"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Quick View / Product Detail Modal */}
      {quickViewProduct && (
        <div className="modal-backdrop" onClick={() => setQuickViewProduct(null)}>
          <div className="modal-card storefront-quickview-card" onClick={(e) => e.stopPropagation()}>
            <header className="quickview-header">
              <h2>{quickViewProduct.name}</h2>
              <button type="button" className="icon-button" onClick={() => setQuickViewProduct(null)} aria-label="Close">
                <IconClose size={18} />
              </button>
            </header>

            <div className="quickview-body">
              <div className="quickview-img-side">
                {quickViewProduct.featured_image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={quickViewProduct.featured_image_url} alt={quickViewProduct.name} />
                ) : (
                  <div className="prod-img-fallback big">
                    <IconPackage size={36} />
                  </div>
                )}
                {quickViewProduct.images?.length > 1 && (
                  <div className="quickview-image-gallery">
                    {quickViewProduct.images.map((image, index) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={`${image}-${index}`} src={image} alt={`${quickViewProduct.name} ${index + 1}`} />
                    ))}
                  </div>
                )}
              </div>

              <div className="quickview-details-side">
                <div className="prod-meta">
                  {quickViewProduct.brand && <span>Brand: {quickViewProduct.brand}</span>}
                  {quickViewProduct.category_name && <span>Category: {quickViewProduct.category_name}</span>}
                  {quickViewProduct.sku && <span>SKU: {quickViewProduct.sku}</span>}
                </div>

                <div className="quickview-price">
                  <strong>{currency} {Number(quickViewProduct.price).toLocaleString()}</strong>
                  <span className={Number(quickViewProduct.quantity) > 0 ? "stock-tag in-stock" : "stock-tag out-of-stock"}>
                    {Number(quickViewProduct.quantity) > 0 ? `${quickViewProduct.quantity} available` : "Out of stock"}
                  </span>
                </div>

                {quickViewProduct.description && (
                  <div
                    className="quickview-desc"
                    dangerouslySetInnerHTML={{ __html: quickViewProduct.description }}
                  />
                )}

                {/* Available Variants for this Product */}
                {(() => {
                  const siblingVariants = data.products.filter((p) => p.product_id === quickViewProduct.product_id);
                  if (siblingVariants.length > 1) {
                    return (
                      <div className="quickview-variant-picker">
                        <label>Choose Variant:</label>
                        <div className="variant-options-grid">
                          {siblingVariants.map((v) => {
                            const isSelected = v.variant_id === quickViewProduct.variant_id;
                            const optText = Object.entries(v.options).map(([k, val]) => `${k}: ${val}`).join(" · ") || v.sku || "Standard";
                            return (
                              <button
                                key={v.variant_id}
                                type="button"
                                className={`variant-option-btn ${isSelected ? "selected" : ""}`}
                                onClick={() => setQuickViewProduct(v)}
                              >
                                <strong>{optText}</strong>
                                <small>{currency} {Number(v.price).toLocaleString()}</small>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                <div className="quickview-actions">
                  <a
                    href={getWhatsAppUrl(quickViewProduct)}
                    target="_blank"
                    rel="noreferrer"
                    className="public-btn-secondary whatsapp-btn"
                  >
                    <IconWhatsApp size={15} /> Order via WhatsApp
                  </a>
                  <button
                    type="button"
                    className="public-btn-primary"
                    disabled={Number(quickViewProduct.quantity) <= 0}
                    onClick={() => {
                      addToCart(quickViewProduct, 1);
                      setQuickViewProduct(null);
                    }}
                  >
                    Add to Cart ({currency} {Number(quickViewProduct.price).toLocaleString()})
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer Slide-Over */}
      {cartDrawerOpen && (
        <div className="modal-backdrop cart-drawer-backdrop" onClick={() => setCartDrawerOpen(false)}>
          <aside className="cart-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <header className="cart-drawer-header">
              <h3>Shopping Cart ({cartCount})</h3>
              <button type="button" className="icon-button" onClick={() => setCartDrawerOpen(false)} aria-label="Close">
                <IconClose size={18} />
              </button>
            </header>

            {orderConfirmation ? (
              <div className="cart-order-confirmed">
                <div className="confirmed-icon">
                  <IconCheckCircle size={44} style={{ color: "#10b981" }} />
                </div>
                <h4>Thank You!</h4>
                <p>{orderConfirmation}</p>
                <button
                  type="button"
                  className="public-btn-primary"
                  onClick={() => {
                    setOrderConfirmation(null);
                    setCartDrawerOpen(false);
                  }}
                >
                  Continue Shopping
                </button>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="cart-drawer-empty">
                <IconCart size={40} style={{ color: "#cbd5e1", margin: "0 auto 12px", display: "block" }} />
                <p>Your cart is empty.</p>
                <button
                  type="button"
                  className="public-btn-secondary"
                  onClick={() => setCartDrawerOpen(false)}
                >
                  Browse Products
                </button>
              </div>
            ) : (
              <div className="cart-drawer-body">
                {/* Cart Items List */}
                <div className="cart-items-list">
                  {cartItems.map(({ variant, quantity }) => (
                    <div key={variant.variant_id} className="cart-item-row">
                      <div className="cart-item-info">
                        <strong>{variant.name}</strong>
                        {Object.keys(variant.options).length > 0 && (
                          <small className="muted">
                            {Object.entries(variant.options).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                          </small>
                        )}
                        <span className="cart-item-unit-price">
                          {currency} {Number(variant.price).toLocaleString()}
                        </span>
                      </div>

                      <div className="cart-item-stepper">
                        <button
                          type="button"
                          onClick={() => updateQuantity(variant.variant_id, quantity - 1, Number(variant.quantity))}
                        >
                          −
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(variant.variant_id, quantity + 1, Number(variant.quantity))}
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="cart-remove-btn"
                        onClick={() => updateQuantity(variant.variant_id, 0, 0)}
                        title="Remove item"
                        aria-label="Remove item"
                      >
                        <IconTrash size={16} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="cart-summary-total">
                  <span>Subtotal:</span>
                  <strong>{currency} {cartTotal.toLocaleString()}</strong>
                </div>

                {/* Instant Checkout Form */}
                <form className="cart-checkout-form" onSubmit={(e) => void handlePlaceOrder(e)}>
                  <h4>Checkout & Delivery Details</h4>

                  {error && <div className="notice error">{error}</div>}

                  <label>
                    Pickup / Delivery Location *
                    <select
                      required
                      value={checkoutLocationId}
                      onChange={(e) => setCheckoutLocationId(e.target.value)}
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={String(loc.id)}>
                          {loc.name} {loc.city ? `(${loc.city})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Your Name *
                    <input
                      required
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Ali Khan"
                    />
                  </label>

                  <label>
                    WhatsApp / Phone *
                    <input
                      required
                      maxLength={40}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="e.g. 0300 1234567"
                    />
                  </label>

                  <label>
                    Email (Optional)
                    <input
                      type="email"
                      maxLength={255}
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="name@example.com"
                    />
                  </label>

                  <label>
                    Delivery Address / Instructions (Optional)
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="House, street, landmark..."
                    />
                  </label>

                  <button
                    type="submit"
                    className="public-btn-primary full-width"
                    disabled={checkoutBusy}
                  >
                    {checkoutBusy ? "Placing Order…" : `Place Order (${currency} ${cartTotal.toLocaleString()})`}
                  </button>
                </form>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Footer */}
      <footer className="public-store-footer">
        <p>© {new Date().getFullYear()} {store.name}. Powered by <Link href="/">POS for Shops</Link>.</p>
      </footer>
    </div>
  );
}
