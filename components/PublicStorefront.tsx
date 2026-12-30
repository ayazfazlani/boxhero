"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  IconCart,
  IconStore,
  IconPin,
  IconClose,
  IconTrash,
  IconCheckCircle,
  IconPackage,
  IconSearch,
  IconWhatsApp,
} from "@/components/icons/PublicIcons";
import { buildStorefrontWhatsAppOrderUrl } from "@/lib/storefront-whatsapp";
import { buildStorefrontOrderPdf } from "@/lib/storefront-order-pdf";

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

function stockAtLocation(variant: PublicVariant, locationId: string) {
  if (!variant.stock_by_location) return Number(variant.quantity);
  const balance = variant.stock_by_location.find((entry) => String(entry.location_id) === locationId);
  return Number(balance?.quantity ?? 0);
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
  const [whatsappConfirmationUrl, setWhatsappConfirmationUrl] = useState<string | null>(null);
  const checkoutFormRef = useRef<HTMLFormElement>(null);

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

  useEffect(() => {
    if (!cartDrawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCartDrawerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [cartDrawerOpen]);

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
  const availableCheckoutLocations = useMemo(
    () => (data?.locations ?? []).filter((location) =>
      cartItems.every(({ variant, quantity }) => stockAtLocation(variant, String(location.id)) >= quantity)
    ),
    [cartItems, data?.locations]
  );

  const cartTotal = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + Number(item.variant.price) * item.quantity, 0);
  }, [cartItems]);

  const cartCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  function addToCart(variant: PublicVariant, quantity = 1) {
    const requestedCart = { ...cart, [variant.variant_id]: (cart[variant.variant_id] || 0) + quantity };
    const possibleLocations = (data?.locations ?? []).filter((location) => {
      if (selectedLocationId !== "all" && String(location.id) !== selectedLocationId) return false;
      return Object.entries(requestedCart).every(([variantId, requestedQuantity]) => {
        const cartVariant = data?.products.find((item) => item.variant_id === variantId);
        return Boolean(cartVariant && stockAtLocation(cartVariant, String(location.id)) >= requestedQuantity);
      });
    });
    const destination = possibleLocations.find((location) => String(location.id) === checkoutLocationId)
      ?? possibleLocations[0];
    if (!destination) {
      setError("Your cart needs one pickup location that has all selected items in stock. Choose a location or remove an item.");
      setCartDrawerOpen(true);
      return;
    }
    setError("");
    setOrderConfirmation(null);
    setWhatsappConfirmationUrl(null);
    setCheckoutLocationId(String(destination.id));
    setCart(requestedCart);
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

  async function submitOrder(sendToWhatsApp: boolean, whatsappUrl: string | null = null) {
    if (!checkoutLocationId || cartItems.length === 0 || checkoutBusy) return;
    const whatsappWindow = sendToWhatsApp ? window.open("", "_blank") : null;
    if (whatsappWindow) whatsappWindow.opener = null;
    setCheckoutBusy(true);
    setError("");
    setWhatsappConfirmationUrl(null);
    try {
      const response = await fetch(`/api/saas/public-store/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: customerName,
          email: customerEmail,
          phone: customerPhone,
          deliveryInstructions: customerAddress,
          locationId: checkoutLocationId,
          items: cartItems.map((item) => ({
            variantId: Number(item.variant.variant_id),
            quantity: item.quantity,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not place order.");
      const orderNumber = typeof result.orderNumber === "string" ? result.orderNumber : "";
      let confirmationUrl: string | null = null;
      if (sendToWhatsApp && whatsappUrl && orderNumber) {
        const messageUrl = new URL(whatsappUrl);
        const message = messageUrl.searchParams.get("text") || "";
        messageUrl.searchParams.set("text", `${message}\nOrder reference: ${orderNumber}`);
        confirmationUrl = messageUrl.toString();
        setWhatsappConfirmationUrl(confirmationUrl);
        if (whatsappWindow) whatsappWindow.location.href = confirmationUrl;
      }
      const confirmation = `Order #${orderNumber} was received. The store will confirm availability, delivery or pickup, and payment details.`;
      setOrderConfirmation(sendToWhatsApp
        ? `${confirmation} ${whatsappWindow ? "WhatsApp opened with the order ready to send." : "Open WhatsApp below to notify the store."}`
        : confirmation);
      setCart({});
      setCustomerName("");
      setCustomerEmail("");
      setCustomerPhone("");
      setCustomerAddress("");
    } catch (err) {
      whatsappWindow?.close();
      setError(err instanceof Error ? err.message : "Failed to place order.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitOrder(false);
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
  const selectedLocation = locations.find((location) => String(location.id) === checkoutLocationId);
  const whatsappOrderUrl = buildStorefrontWhatsAppOrderUrl({
    phone: store.whatsapp_phone || "",
    storeName: store.name,
    items: cartItems.map(({ variant, quantity }) => ({
      name: variant.name,
      options: Object.entries(variant.options || {}).map(([key, value]) => `${key}: ${value}`),
      quantity,
      unitPrice: Number(variant.price),
      currency: variant.currency || currency,
    })),
    subtotal: cartTotal,
    currency,
    locationName: selectedLocation
      ? [selectedLocation.name, selectedLocation.city].filter(Boolean).join(" · ")
      : undefined,
    customerName,
    customerPhone,
    customerEmail,
    deliveryInstructions: customerAddress,
  });
  function downloadOrderListPdf() {
    const locationName = locations.find((location) => String(location.id) === checkoutLocationId);
    const lines = [
      `${store.name} - Order list`,
      `Created: ${new Date().toLocaleString()}`,
      `Pickup / delivery: ${[locationName?.name, locationName?.city].filter(Boolean).join(" - ") || "Not selected"}`,
      ...(customerName.trim() ? [`Customer: ${customerName.trim()}`] : []),
      ...(customerPhone.trim() ? [`Phone: ${customerPhone.trim()}`] : []),
      "",
      ...cartItems.flatMap(({ variant, quantity }) => {
        const options = Object.entries(variant.options ?? {}).map(([key, value]) => `${key}: ${value}`).join(", ");
        const lineTotal = Number(variant.price) * quantity;
        return [
          `${quantity} x ${variant.name}${options ? ` (${options})` : ""}`,
          `   ${variant.currency || currency} ${Number(variant.price).toLocaleString()} each - ${variant.currency || currency} ${lineTotal.toLocaleString()}`,
        ];
      }),
      "",
      `Subtotal: ${currency} ${cartTotal.toLocaleString()}`,
      "Delivery charges and taxes, if any, are confirmed by the store.",
    ];
    const pdf = new Blob([buildStorefrontOrderPdf(lines)], { type: "application/pdf" });
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    const filename = store.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "store";
    link.href = url;
    link.download = `${filename}-order-list.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function handleWhatsAppOrder() {
    if (!checkoutFormRef.current?.reportValidity()) return;
    void submitOrder(true, whatsappOrderUrl);
  }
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
          <div className="storefront-brand-lockup">
            <Link href="/" className="storefront-platform-brand" aria-label="POS for Shops home">
              <span className="storefront-platform-brand-mark"><IconStore size={18} /></span>
              <span>
                <strong>POS for Shops</strong>
                <small>Storefront</small>
              </span>
            </Link>
            <span className="storefront-topbar-divider" aria-hidden="true" />
            <span className="storefront-topbar-store-name">{store.name}</span>
          </div>
          <div className="storefront-topbar-actions">
            <Link href="/stores" className="storefront-directory-link">Browse stores</Link>
            <button
              type="button"
              className="storefront-cart-trigger"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open cart${cartCount > 0 ? `, ${cartCount} items` : ""}`}
            >
              <IconCart size={18} /> <span>Cart</span>
              {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Header Banner */}
      <section className="storefront-hero">
        <div className={`storefront-cover ${store.banner_url ? "has-banner" : ""}`}>
          {store.banner_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.banner_url} alt="" />
          )}
          <div className="storefront-cover-overlay" />
        </div>

        <div className="storefront-hero-card">
          <div className="storefront-avatar">
            <span aria-hidden="true">{store.name.charAt(0).toUpperCase()}</span>
            {store.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.logo_url}
                alt={store.name}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            )}
          </div>
          <div className="storefront-info">
            <div className="storefront-title-row">
              <h1>{store.name}</h1>
              <span className="storefront-status-badge">Official storefront</span>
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
                  {availableCheckoutLocations.map((loc) => (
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
        <div className="storefront-section-heading">
          <div>
            <span className="storefront-section-eyebrow">The collection</span>
            <h2>Find something you love</h2>
          </div>
          <span>{filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}</span>
        </div>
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
              const totalStock = variants.reduce((sum, variant) => sum + (
                selectedLocationId === "all"
                  ? Number(variant.quantity || 0)
                  : stockAtLocation(variant, selectedLocationId)
              ), 0);
              const minPrice = Math.min(...variants.map((v) => Number(v.price)));
              const hasMultipleVariants = variants.length > 1;
              const productImage = main.featured_image_url || main.images[0] || null;
              const productHref = `/store/${encodeURIComponent(store.storefront_slug || slug)}/product/${encodeURIComponent(main.public_slug || main.product_id)}`;

              return (
                <article key={main.product_id} className="storefront-product-card">
                  {/* Product Image */}
                  <Link href={productHref} className="prod-img-box" aria-label={`View ${main.name}`}>
                    {productImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={productImage} alt={main.name} />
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
                  </Link>

                  {/* Card Content */}
                  <div className="prod-card-body">
                    <div className="prod-meta">
                      {main.brand && <span className="prod-brand">{main.brand}</span>}
                      {main.category_name && <span className="prod-cat">{main.category_name}</span>}
                    </div>

                    <h3 className="prod-title">
                      <Link href={productHref}>{main.name}</Link>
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
                        <Link href={productHref} className="storefront-view-btn">
                          View details
                        </Link>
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
                {quickViewProduct.featured_image_url || quickViewProduct.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={quickViewProduct.featured_image_url || quickViewProduct.images[0]}
                    alt={quickViewProduct.name}
                  />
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
                  <Link
                    href={`/store/${encodeURIComponent(store.storefront_slug || slug)}/product/${encodeURIComponent(quickViewProduct.public_slug || quickViewProduct.product_id)}`}
                    className="storefront-view-btn"
                  >
                    View full product details
                  </Link>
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
          <aside
            className="cart-drawer-panel open"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="cart-drawer-header">
              <div>
                <span className="cart-drawer-eyebrow">YOUR ORDER</span>
                <h2 id="cart-drawer-title">Shopping cart <span>({cartCount})</span></h2>
              </div>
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
                {whatsappConfirmationUrl && (
                  <a className="cart-whatsapp-order" href={whatsappConfirmationUrl} target="_blank" rel="noopener noreferrer">
                    <IconWhatsApp size={19} />
                    <span>Open WhatsApp to notify the store</span>
                  </a>
                )}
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
                {error && <p className="notice error" role="alert">{error}</p>}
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
                      <div className="cart-item-image">
                        {variant.featured_image_url || variant.images[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={variant.featured_image_url || variant.images[0]} alt="" />
                        ) : (
                          <IconPackage size={20} />
                        )}
                      </div>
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
                          aria-label={`Decrease ${variant.name} quantity`}
                        >
                          −
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(variant.variant_id, quantity + 1, stockAtLocation(variant, checkoutLocationId))}
                          disabled={quantity >= stockAtLocation(variant, checkoutLocationId)}
                          aria-label={`Increase ${variant.name} quantity`}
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
                <p className="cart-subtotal-note">Delivery charges and taxes, if any, are confirmed by the store.</p>

                <form ref={checkoutFormRef} className="cart-checkout-form" onSubmit={handlePlaceOrder}>
                  <div className="cart-checkout-heading">
                    <span className="cart-drawer-eyebrow">CHECKOUT</span>
                    <h3>How would you like to order?</h3>
                    <p>Your order is saved to the store dashboard. WhatsApp opens with the order details ready for you to send.</p>
                  </div>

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

                  {whatsappOrderUrl ? (
                    <button
                      type="button"
                      className="cart-whatsapp-order"
                      disabled={checkoutBusy}
                      onClick={handleWhatsAppOrder}
                    >
                      <IconWhatsApp size={19} />
                      <span>{checkoutBusy ? "Creating order…" : "Place order & open WhatsApp"}</span>
                    </button>
                  ) : (
                    <p className="cart-whatsapp-unavailable">
                      WhatsApp isn’t configured for this store. You can still submit an order request and the store will see it on the dashboard.
                    </p>
                  )}
                  {whatsappOrderUrl && (
                    <p className="cart-order-note">
                      The order is recorded first. Review the prepared WhatsApp message and tap Send to notify the store.
                    </p>
                  )}

                  <button
                    type="button"
                    className="public-btn-secondary full-width"
                    onClick={downloadOrderListPdf}
                  >
                    Download order list PDF
                  </button>
                  <div className="cart-order-divider"><span>or save without opening WhatsApp</span></div>
                  <p className="cart-order-note">
                    The store will follow up to confirm fulfillment and payment. This does not process an online payment.
                  </p>
                  <button
                    type="submit"
                    className="public-btn-primary full-width cart-online-order"
                    disabled={checkoutBusy}
                  >
                    {checkoutBusy ? "Submitting…" : `Submit order request · ${currency} ${cartTotal.toLocaleString()}`}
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
