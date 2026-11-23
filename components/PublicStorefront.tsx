"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

type PublicVariant = {
  product_id: string;
  name: string;
  description: string | null;
  brand: string | null;
  category_name: string | null;
  public_slug: string | null;
  featured_image_url: string | null;
  variant_id: string;
  sku: string | null;
  options: Record<string, string>;
  price: string;
  currency: string;
  quantity: string;
};
type PublicLocation = { id: string; name: string; city: string | null; country_code: string };
type PublicStoreData = {
  store: {
    id: number; name: string; category_name: string; business_category: string;
    default_currency: string; description: string | null; seo_title: string | null;
    seo_description: string | null; logo_url: string | null; banner_url: string | null;
  };
  locations: PublicLocation[];
  products: PublicVariant[];
};

function sanitizedRichText(value: string | null): string {
  if (!value) return "";
  if (typeof DOMParser === "undefined") return value.replace(/<[^>]*>/g, "");
  const parsed = new DOMParser().parseFromString(value, "text/html");
  parsed.querySelectorAll("script, style, iframe, object, embed").forEach((element) => element.remove());
  parsed.querySelectorAll("*").forEach((element) => {
    for (const attribute of [...element.attributes]) {
      if (!["href", "title", "target", "rel"].includes(attribute.name) || /^javascript:/i.test(attribute.value)) {
        element.removeAttribute(attribute.name);
      }
    }
  });
  return parsed.body.innerHTML;
}

export function PublicStorefront({ slug }: { slug: string }) {
  const [data, setData] = useState<PublicStoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [locationId, setLocationId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");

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
    if (data?.locations.length && !locationId) setLocationId(String(data.locations[0].id));
  }, [data, locationId]);

  useEffect(() => {
    if (!data) return;
    document.title = data.store.seo_title || data.store.name;
    const description = document.querySelector('meta[name="description"]') ?? document.createElement("meta");
    description.setAttribute("name", "description");
    description.setAttribute("content", data.store.seo_description || data.store.description?.replace(/<[^>]*>/g, "").slice(0, 160) || "");
    if (!description.parentElement) document.head.appendChild(description);
  }, [data]);

  const categories = useMemo(
    () => [...new Set((data?.products ?? []).map((product) => product.category_name).filter((value): value is string => Boolean(value)))].sort(),
    [data]
  );
  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.products ?? []).filter((product) => {
      const matchesSearch = !term || `${product.name} ${product.brand ?? ""} ${product.sku ?? ""}`.toLowerCase().includes(term);
      const matchesCategory = category === "all" || product.category_name === category;
      return matchesSearch && matchesCategory;
    });
  }, [data, search, category]);

  const cartItems = useMemo(
    () => (data?.products ?? []).filter((product) => (cart[product.variant_id] ?? 0) > 0),
    [data, cart]
  );
  const total = cartItems.reduce(
    (sum, product) => sum + Number(product.price) * (cart[product.variant_id] ?? 0),
    0
  );

  function setQuantity(variantId: string, quantity: number, available: number) {
    setCart((current) => {
      const next = { ...current };
      const safeQuantity = Math.max(0, Math.min(quantity, available));
      if (safeQuantity === 0) delete next[variantId];
      else next[variantId] = safeQuantity;
      return next;
    });
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setOrderMessage("");
    try {
      const response = await fetch(`/api/saas/public-store/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          locationId,
          items: cartItems.map((product) => ({
            variantId: Number(product.variant_id),
            quantity: cart[product.variant_id],
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not place this order.");
      setOrderMessage(`Order ${result.orderNumber} placed successfully.`);
      setCart({});
      setName("");
      setEmail("");
      setPhone("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not place this order.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="public-store"><p>Loading store…</p></main>;
  if (error && !data) return <main className="public-store"><div className="public-store-error">{error}</div></main>;
  if (!data) return null;

  return (
    <main className="public-store">
      <header className="public-store-header">
        <div>
          {data.store.logo_url && <img className="public-store-logo" src={data.store.logo_url} alt="" />}
          <span>PUBLIC STORE</span>
          <h1>{data.store.name}</h1>
          <p>{data.store.category_name || data.store.business_category}</p>
        </div>
        <strong>{cartItems.reduce((sum, product) => sum + cart[product.variant_id], 0)} in cart</strong>
      </header>
      {data.store.banner_url && <img className="public-store-banner" src={data.store.banner_url} alt="" />}
      {data.store.description && (
        <section className="public-store-description" dangerouslySetInnerHTML={{ __html: sanitizedRichText(data.store.description) }} />
      )}
      {orderMessage && <div className="public-store-success" role="status">{orderMessage}</div>}
      {error && <div className="public-store-error" role="alert">{error}</div>}
      <div className="public-store-toolbar">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products" aria-label="Search products" />
        <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter category">
          <option value="all">All categories</option>
          {categories.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      </div>
      <div className="public-store-layout">
        <section className="public-store-products">
          {filteredProducts.map((product) => {
            const quantity = cart[product.variant_id] ?? 0;
            const available = Math.floor(Number(product.quantity));
            return (
              <article className="public-store-product" key={product.variant_id}>
                {product.featured_image_url
                  ? <img className="public-store-product-image" src={product.featured_image_url} alt={product.name} />
                  : <span className="public-store-product-mark">{product.name.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <span className="public-store-category">{product.category_name || "Product"}</span>
                  <h2>{product.name}</h2>
                  {product.brand && <p className="public-store-brand">{product.brand}</p>}
                  {product.description && (
                    <div className="public-store-product-description" dangerouslySetInnerHTML={{ __html: sanitizedRichText(product.description) }} />
                  )}
                  {Object.entries(product.options).map(([key, value]) => (
                    <small className="public-store-option" key={key}>{key}: {value}</small>
                  ))}
                  <strong>{product.currency} {Number(product.price).toFixed(2)}</strong>
                  <small>{available > 0 ? `${available} available` : "Out of stock"}</small>
                </div>
                <div className="public-store-product-action">
                  {available > 0 ? (
                    quantity === 0 ? (
                      <button type="button" className="button primary" onClick={() => setQuantity(product.variant_id, 1, available)}>Add</button>
                    ) : (
                      <div className="public-store-quantity">
                        <button type="button" onClick={() => setQuantity(product.variant_id, quantity - 1, available)} aria-label="Decrease quantity">−</button>
                        <strong>{quantity}</strong>
                        <button type="button" onClick={() => setQuantity(product.variant_id, quantity + 1, available)} aria-label="Increase quantity">+</button>
                      </div>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
          {!filteredProducts.length && <div className="public-store-empty">No matching products.</div>}
        </section>
        <aside className="public-store-cart">
          <h2>Your order</h2>
          {!cartItems.length ? (
            <p className="public-store-empty">Your cart is empty.</p>
          ) : (
            <>
              {cartItems.map((product) => (
                <div className="public-store-cart-row" key={product.variant_id}>
                  <div><strong>{product.name}</strong><small>{product.sku || "Default variant"}</small></div>
                  <span>{cart[product.variant_id]} × {product.currency} {Number(product.price).toFixed(2)}</span>
                </div>
              ))}
              <div className="public-store-total"><span>Total</span><strong>{data.store.default_currency} {total.toFixed(2)}</strong></div>
              <form onSubmit={placeOrder}>
                <label>Pickup location
                  <select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                    {data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""}</option>)}
                  </select>
                </label>
                <label>Your name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label>Email<input type="email" maxLength={255} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label>Phone<input maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                <button className="button primary" disabled={busy}>{busy ? "Placing order…" : "Place order"}</button>
              </form>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
