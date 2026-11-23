"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";

type Store = SaasUser["stores"][number];
type Location = {
  id: string | number;
  name: string;
  city: string | null;
  is_default: boolean;
};
type Variant = {
  variant_id: string;
  sku: string | null;
  barcode: string | null;
  options: Record<string, string>;
  price: string;
  cost: string;
  currency: string;
  stock_quantity: string;
  stock_by_location: Array<{
    locationId: string | number;
    locationName: string;
    quantity: string;
  }>;
};
type Product = {
  product_id: string;
  name: string;
  category_name: string | null;
  public_published: boolean;
  public_slug: string | null;
  public_description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  featured_image_url: string | null;
  description: string | null;
  brand: string | null;
  status: string;
  category_details: Record<string, string | number | boolean | null>;
  variants: Variant[];
};
type CatalogResponse = {
  store: { name: string; business_category: string; category_name: string; default_currency: string };
  products: Array<Record<string, unknown>>;
  productCategories: string[];
  locations: Location[];
  barcodeScanningEnabled: boolean;
  productLimit: number | null;
  productCount: number;
};
type VariantForm = {
  sku: string;
  barcode: string;
  options: string;
  price: string;
  cost: string;
  quantity: string;
  locationId: string;
};

const categoryLabels: Record<string, string> = {
  general_retail: "General retail",
  clothing: "Clothing & fashion",
  electronics: "Electronics",
  mobile: "Mobile shop & services",
  pharmacy: "Pharmacy",
  hotel: "Hotel & hospitality",
  other: "Other business",
};
const categoryDetailLabels: Record<string, string> = {
  department: "Department",
  unitOfMeasure: "Unit",
  reorderLevel: "Reorder level",
  fit: "Fit",
  material: "Material",
  season: "Season",
  manufacturer: "Manufacturer",
  modelNumber: "Model number",
  model: "Model",
  deviceType: "Device type",
  itemCondition: "Condition",
  mobileWarrantyMonths: "Warranty (months)",
  warrantyMonths: "Warranty (months)",
  activeIngredient: "Active ingredient",
  dosageForm: "Dosage form",
  strength: "Strength",
  prescriptionRequired: "Prescription required",
  serviceType: "Service type",
  capacity: "Capacity",
  nightlyRate: "Nightly rate",
  productType: "Product type",
};

function freshVariant(locationId = ""): VariantForm {
  return { sku: "", barcode: "", options: "", price: "", cost: "", quantity: "0", locationId };
}

function parseOptions(value: string): Record<string, string> {
  if (!value.trim()) return {};
  const options: Record<string, string> = {};
  for (const pair of value.split(",")) {
    const separator = pair.indexOf("=");
    if (separator <= 0 || separator === pair.length - 1) {
      throw new Error("Write variant options like Color=Blue, Size=Medium.");
    }
    const key = pair.slice(0, separator).trim();
    const option = pair.slice(separator + 1).trim();
    if (!key || !option || key in options) {
      throw new Error("Variant option names must be filled in and unique.");
    }
    options[key] = option;
  }
  return options;
}

export function SaasCatalog({ user }: { user: SaasUser }) {
  const [storeId, setStoreId] = useState(user.stores[0]?.id.toString() ?? "");
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [showBarcode, setShowBarcode] = useState(false);
  const [publicPublished, setPublicPublished] = useState(false);
  const [publicDescription, setPublicDescription] = useState("");
  const [publicSlug, setPublicSlug] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [featuredImageUrl, setFeaturedImageUrl] = useState("");
  const [variants, setVariants] = useState<VariantForm[]>([freshVariant()]);
  const [categoryData, setCategoryData] = useState<Record<string, string | boolean>>({
    prescriptionRequired: false,
  });
  const [receiving, setReceiving] = useState<string | null>(null);
  const [receiveQuantity, setReceiveQuantity] = useState("");
  const [receiveLocationId, setReceiveLocationId] = useState("");
  const [receiveError, setReceiveError] = useState("");
  const [receiveBusy, setReceiveBusy] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState("");
  const { selectedStoreId, setSelectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);

  useEffect(() => {
    if (selectedStoreId && String(selectedStoreId) !== storeId &&
        user.stores.some((store) => store.id === selectedStoreId)) {
      setStoreId(String(selectedStoreId));
      setSelectedProductId("");
      setReceiving(null);
      setCategoryData({ prescriptionRequired: false });
    }
  }, [selectedStoreId, storeId, user.stores]);

  useEffect(() => {
    setCategoryData({ prescriptionRequired: false });
  }, [storeId]);

  const selectedStore = useMemo(
    () => user.stores.find((store) => store.id.toString() === storeId),
    [storeId, user.stores]
  );

  const loadCatalog = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      setLoadError("Your account does not have an active store yet.");
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(`/api/saas/catalog?storeId=${encodeURIComponent(storeId)}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load products.");
      setCatalog(result as CatalogResponse);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load products.");
      setCatalog(null);
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const products = useMemo<Product[]>(() => {
    const grouped = new Map<string, Product>();
    for (const row of catalog?.products ?? []) {
      const productId = String(row.product_id);
      let product = grouped.get(productId);
      if (!product) {
        product = {
          product_id: productId,
          name: String(row.name),
          category_name: typeof row.category_name === "string" ? row.category_name : null,
          public_published: row.public_published === true,
          public_slug: typeof row.public_slug === "string" ? row.public_slug : null,
          public_description: typeof row.public_description === "string" ? row.public_description : null,
          seo_title: typeof row.seo_title === "string" ? row.seo_title : null,
          seo_description: typeof row.seo_description === "string" ? row.seo_description : null,
          featured_image_url: typeof row.featured_image_url === "string" ? row.featured_image_url : null,
          description: typeof row.description === "string" ? row.description : null,
          brand: typeof row.brand === "string" ? row.brand : null,
          status: String(row.status),
          category_details: row.category_details && typeof row.category_details === "object"
            ? row.category_details as Product["category_details"]
            : {},
          variants: [],
        };
        grouped.set(productId, product);
      }
      product.variants.push({
        variant_id: String(row.variant_id),
        sku: typeof row.sku === "string" ? row.sku : null,
        barcode: typeof row.barcode === "string" ? row.barcode : null,
        options: row.options && typeof row.options === "object"
          ? row.options as Record<string, string>
          : {},
        price: String(row.price),
        cost: String(row.cost),
        currency: String(row.currency),
        stock_quantity: String(row.stock_quantity),
        stock_by_location: Array.isArray(row.stock_by_location)
          ? row.stock_by_location as Variant["stock_by_location"]
          : [],
      });
    }
    return [...grouped.values()];
  }, [catalog?.products]);
  const selectedProduct =
    products.find((product) => product.product_id === selectedProductId) ?? products[0] ?? null;

  useEffect(() => {
    if (!selectedProduct) return;
    setPublicPublished(selectedProduct.public_published);
    setPublicDescription(selectedProduct.public_description ?? "");
    setPublicSlug(selectedProduct.public_slug ?? "");
    setSeoTitle(selectedProduct.seo_title ?? "");
    setSeoDescription(selectedProduct.seo_description ?? "");
    setFeaturedImageUrl(selectedProduct.featured_image_url ?? "");
  }, [selectedProduct?.product_id]);

  function updateVariant(index: number, key: keyof VariantForm, value: string) {
    setVariants((current) => current.map((variant, variantIndex) =>
      variantIndex === index ? { ...variant, [key]: value } : variant
    ));
  }

  function updateCategoryData(key: string, value: string | boolean) {
    setCategoryData((current) => ({ ...current, [key]: value }));
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const payloadVariants = variants.map((variant) => ({
        sku: variant.sku,
        barcode: variant.barcode,
        options: parseOptions(variant.options),
        price: Number(variant.price),
        cost: Number(variant.cost),
        quantity: Number(variant.quantity),
        locationId: Number(variant.locationId),
      }));
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          name,
          brand,
          categoryName: productCategory.trim(),
          publicPublished,
          publicDescription,
          publicSlug,
          seoTitle,
          seoDescription,
          featuredImageUrl,
          variants: payloadVariants,
          categoryData,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save product.");
      setSelectedProductId(String(result.productId));
      setName("");
      setBrand("");
      setProductCategory("");
      setShowBarcode(false);
      setPublicPublished(false);
      setPublicDescription("");
      setPublicSlug("");
      setSeoTitle("");
      setSeoDescription("");
      setFeaturedImageUrl("");
      setVariants([freshVariant(catalog?.locations[0]?.id.toString() ?? "")]);
      setCategoryData({ prescriptionRequired: false });
      setFormOpen(false);
      setNotice("Product and opening stock saved.");
      await loadCatalog();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save product.");
    } finally {
      setBusy(false);
    }
  }

  async function savePublicProduct() {
    if (!selectedProduct) return;
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.public.update",
          storeId: Number(storeId),
          productId: Number(selectedProduct.product_id),
          publicPublished,
          publicDescription,
          publicSlug,
          seoTitle,
          seoDescription,
          featuredImageUrl,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save public product settings.");
      setNotice("Public product settings saved.");
      await loadCatalog();
    } catch (error) {
      setNotice("");
      setFormError(error instanceof Error ? error.message : "Could not save public product settings.");
    } finally {
      setBusy(false);
    }
  }

  async function receiveStock(variant: Variant) {
    setReceiveBusy(true);
    setReceiveError("");
    try {
      const quantity = Number(receiveQuantity);
      if (!receiveLocationId || !Number.isInteger(quantity) || quantity < 1) {
        throw new Error("Choose a location and enter a positive whole-number quantity.");
      }
      const response = await fetch("/api/saas/inventory/receive", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          locationId: Number(receiveLocationId),
          variantId: Number(variant.variant_id),
          quantity,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not receive stock.");
      setNotice(`${quantity} units received. New balance: ${result.quantity}.`);
      setReceiveQuantity("");
      setReceiving(null);
      await loadCatalog();
    } catch (error) {
      setReceiveError(error instanceof Error ? error.message : "Could not receive stock.");
    } finally {
      setReceiveBusy(false);
    }
  }

  const category = catalog?.store.business_category ?? selectedStore?.business_category ?? "other";

  return (
    <div className="saas-shell">
      <header className="saas-header">
        <div>
          <h1>{category === "hotel" ? "Hotel catalog & inventory" : "Products & inventory"}</h1>
          <p>{category === "hotel"
            ? "Manage hotel services and inventory items with hospitality-specific details."
            : "Manage category-specific product details, variants, and stock by location."}</p>
        </div>
        <div className="saas-catalog-actions">
          {user.stores.length > 1 && (
            <label>
              Store
              <select value={storeId} onChange={(event) => {
                setStoreId(event.target.value);
                setSelectedStoreId(Number(event.target.value));
                setSelectedProductId("");
                setReceiving(null);
              }}>
                {user.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>
          )}
          {selectedStore?.permissions.includes("catalog.manage") && selectedStore.permissions.includes("inventory.manage") && (
            <button className="button primary" onClick={() => {
              setFormError("");
              setFormOpen(true);
              setVariants([freshVariant(catalog?.locations[0]?.id.toString() ?? "")]);
            }}>Add product</button>
          )}
        </div>
      </header>

      {notice && <div className="notice success" role="status">{notice}</div>}
      {loadError && <div className="notice error" role="alert">{loadError}</div>}
      {loading ? (
        <section className="saas-card"><p>Loading this store’s catalog…</p></section>
      ) : catalog && (
        <>
          <section className="saas-catalog-summary">
            <div className="saas-card">
              <span className="muted">STORE</span>
              <h2>{catalog.store.name}</h2>
              <p>{catalog.store.category_name || categoryLabels[catalog.store.business_category] || "Business"} · {catalog.store.default_currency}</p>
            </div>
            <div className="saas-card">
              <span className="muted">PRODUCTS</span>
              <h2>{catalog.productCount}{catalog.productLimit === null ? "" : ` / ${catalog.productLimit}`}</h2>
              <p>{catalog.locations.length} inventory locations</p>
            </div>
          </section>

          <section className="saas-card saas-catalog-card">
            <div className="saas-section-heading">
              <div><span className="muted">CATALOG</span><h2>Products</h2></div>
              <button className="button" onClick={() => void loadCatalog()}>Refresh</button>
            </div>
            <div className="saas-catalog-browser">
              <section className="saas-catalog-list-panel">
                <div className="saas-panel-heading">
                  <strong>Item List</strong>
                  <span>{products.length} {products.length === 1 ? "product" : "products"}</span>
                </div>
                {!products.length ? (
                  <div className="saas-empty-state saas-catalog-list-empty">
                    <strong>No products yet</strong>
                    <span>Add an item to see it in this list.</span>
                  </div>
                ) : (
                  <div className="saas-catalog-product-list">
                    {products.map((product) => (
                      <button
                        type="button"
                        key={product.product_id}
                        onClick={() => {
                          setSelectedProductId(product.product_id);
                          setReceiving(null);
                          setReceiveError("");
                        }}
                        className={`saas-catalog-product-button${selectedProduct?.product_id === product.product_id ? " selected" : ""}`}
                        aria-pressed={selectedProduct?.product_id === product.product_id}
                      >
                        <span className="saas-catalog-product-mark">{product.name.slice(0, 1).toUpperCase()}</span>
                        <span className="saas-catalog-product-copy">
                          <strong>{product.name}</strong>
                          <small>{product.brand || "No brand"} · {product.variants.length} {product.variants.length === 1 ? "variant" : "variants"}</small>
                          <small>Stock: {product.variants.reduce((total, variant) => total + Number(variant.stock_quantity), 0)}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-catalog-detail-panel">
                <div className="saas-panel-heading"><strong>Item Details</strong></div>
                {!selectedProduct ? (
                  <div className="saas-empty-state saas-catalog-detail-empty">
                    <strong>Select a product</strong>
                    <span>Choose an item from the list to view its variants and stock by location.</span>
                  </div>
                ) : (
                  <div className="saas-product-detail">
                    <header className="saas-product-detail-heading">
                      <div>
                        <span className="muted">PRODUCT</span>
                        <h3>{selectedProduct.name}</h3>
                        {selectedProduct.category_name && <span className="saas-category-detail">Category: {selectedProduct.category_name}</span>}
                        {selectedProduct.brand && <span>{selectedProduct.brand}</span>}
                        {selectedProduct.description && <p>{selectedProduct.description}</p>}
                        {Object.entries(selectedProduct.category_details)
                          .filter(([, value]) => value !== null && value !== "" && value !== false)
                          .map(([key, value]) => (
                            <span className="saas-category-detail" key={key}>
                              {categoryDetailLabels[key] ?? key}: {typeof value === "boolean" ? "Yes" : String(value)}
                            </span>
                          ))}
                      </div>
                      <span className="saas-product-count">{selectedProduct.variants.length} {selectedProduct.variants.length === 1 ? "variant" : "variants"}</span>
                    </header>
                    <section className="saas-public-product-settings">
                      <div className="saas-panel-heading"><strong>Public store</strong><span>{publicPublished ? "Published" : "Hidden"}</span></div>
                      <label className="saas-checkbox"><input type="checkbox" checked={publicPublished} onChange={(event) => setPublicPublished(event.target.checked)} />Publish this item on the public store</label>
                      {publicPublished && (
                        <div className="form-grid">
                          <label>Product URL<input maxLength={120} value={publicSlug} onChange={(event) => setPublicSlug(event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))} placeholder="product-name" /></label>
                          <label>Featured image URL<input type="url" maxLength={1000} value={featuredImageUrl} onChange={(event) => setFeaturedImageUrl(event.target.value)} placeholder="https://..." /></label>
                          <label>SEO title<input maxLength={70} value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} /></label>
                          <label>SEO description<textarea maxLength={160} value={seoDescription} onChange={(event) => setSeoDescription(event.target.value)} /></label>
                          <label>Store description<textarea className="saas-rich-description" rows={5} maxLength={10000} value={publicDescription} onChange={(event) => setPublicDescription(event.target.value)} placeholder="Write a customer-friendly HTML description..." /></label>
                        </div>
                      )}
                      <button type="button" className="button" disabled={busy} onClick={() => void savePublicProduct()}>{busy ? "Saving…" : "Save public item"}</button>
                    </section>
                    <div className="saas-product-detail-meta">
                      <span>Status <strong>{selectedProduct.status}</strong></span>
                      <span>Total stock <strong>{selectedProduct.variants.reduce((total, variant) => total + Number(variant.stock_quantity), 0)}</strong></span>
                    </div>
                    <div className="saas-detail-variants">
                      {selectedProduct.variants.map((variant) => (
                        <article className="saas-detail-variant" key={variant.variant_id}>
                          <div className="saas-detail-variant-heading">
                            <div>
                              <strong>{Object.entries(variant.options).map(([key, value]) => `${key}: ${value}`).join(" · ") || "Default variant"}</strong>
                              <span>{variant.sku ? `SKU ${variant.sku} · ` : ""}{variant.barcode ? `Barcode ${variant.barcode} · ` : ""}{variant.currency} {Number(variant.price).toFixed(2)}</span>
                            </div>
                            <div className="saas-stock-summary">
                              <strong>{Number(variant.stock_quantity)} in stock</strong>
                              <small>Unit cost: {variant.currency} {Number(variant.cost).toFixed(2)}</small>
                            </div>
                          </div>
                          <div className="saas-detail-location-list">
                            {variant.stock_by_location.map((balance, index) => (
                              <span key={`${balance.locationId}-${index}`}>{balance.locationName}<strong>{Number(balance.quantity)}</strong></span>
                            ))}
                          </div>
                          {selectedStore?.permissions.includes("inventory.manage") && (
                            <button className="button" onClick={() => {
                              setReceiving(variant.variant_id);
                              setReceiveQuantity("");
                              setReceiveLocationId(variant.stock_by_location[0]?.locationId.toString()
                                ?? catalog.locations[0]?.id.toString()
                                ?? "");
                              setReceiveError("");
                            }}>Receive stock</button>
                          )}
                          {receiving === variant.variant_id && (
                            <div className="saas-receive-form">
                              <label>Location<select required value={receiveLocationId} onChange={(event) => setReceiveLocationId(event.target.value)}>
                                {catalog.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""}</option>)}
                              </select></label>
                              <label>Quantity<input autoFocus min="1" step="1" type="number" value={receiveQuantity} onChange={(event) => setReceiveQuantity(event.target.value)} /></label>
                              <button className="button primary" disabled={receiveBusy} onClick={() => void receiveStock(variant)}>{receiveBusy ? "Saving…" : "Save receipt"}</button>
                              <button className="button" disabled={receiveBusy} onClick={() => setReceiving(null)}>Cancel</button>
                              {receiveError && <span className="form-error" role="alert">{receiveError}</span>}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </section>
        </>
      )}

      {formOpen && catalog && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setFormOpen(false);
        }}>
          <section className="modal-card saas-product-modal" role="dialog" aria-modal="true" aria-labelledby="saas-product-title">
            <header><h2 id="saas-product-title">Add a product</h2><button className="icon-button" disabled={busy} onClick={() => setFormOpen(false)} aria-label="Close">×</button></header>
            {formError && <div className="notice error" role="alert">{formError}</div>}
            <form className="stack" onSubmit={(event) => void createProduct(event)}>
              <div className="form-grid">
                <label>Item name<input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label>Category<input required list="product-category-choices" maxLength={120} value={productCategory} onChange={(event) => setProductCategory(event.target.value)} placeholder="Select or type a category" /></label>
                <datalist id="product-category-choices">{catalog.productCategories.map((choice) => <option key={choice} value={choice} />)}</datalist>
                <label>Brand<input maxLength={160} value={brand} onChange={(event) => setBrand(event.target.value)} /></label>
              </div>
              <details className="saas-public-product-settings">
                <summary>Public store settings</summary>
                <label className="saas-checkbox"><input type="checkbox" checked={publicPublished} onChange={(event) => setPublicPublished(event.target.checked)} />Publish this item</label>
                {publicPublished && (
                  <div className="form-grid">
                    <label>Product URL<input maxLength={120} value={publicSlug} onChange={(event) => setPublicSlug(event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))} placeholder="product-name" /></label>
                    <label>Featured image URL<input type="url" maxLength={1000} value={featuredImageUrl} onChange={(event) => setFeaturedImageUrl(event.target.value)} placeholder="https://..." /></label>
                    <label>SEO title<input maxLength={70} value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} /></label>
                    <label>SEO description<textarea maxLength={160} rows={3} value={seoDescription} onChange={(event) => setSeoDescription(event.target.value)} /></label>
                    <label>Store description<textarea className="saas-rich-description" rows={5} maxLength={10000} value={publicDescription} onChange={(event) => setPublicDescription(event.target.value)} placeholder="Customer-friendly description. HTML is allowed." /></label>
                  </div>
                )}
              </details>
              <div className="saas-section-heading">
                <div><strong>Variants</strong><small>Add only if this item has options such as size or color.</small></div>
                <button className="button" type="button" disabled={variants.length >= 100} onClick={() => setVariants((current) => [...current, freshVariant(catalog.locations[0]?.id.toString() ?? "")])}>Add variant</button>
              </div>
              {variants.map((variant, index) => (
                <fieldset className="saas-variant-form" key={index}>
                  <legend>Price & stock</legend>
                  <div className="form-grid">
                    <label>Variant options<input maxLength={300} placeholder="Color=Blue, Size=Medium" value={variant.options} onChange={(event) => updateVariant(index, "options", event.target.value)} /></label>
                    <label>Unit cost ({catalog.store.default_currency})<input required min="0" step="0.0001" type="number" value={variant.cost} onChange={(event) => updateVariant(index, "cost", event.target.value)} /></label>
                    <label>Selling price ({catalog.store.default_currency})<input required min="0" step="0.0001" type="number" value={variant.price} onChange={(event) => updateVariant(index, "price", event.target.value)} /></label>
                    <label>Starting quantity<input required min="0" max="1000000" step="1" type="number" value={variant.quantity} onChange={(event) => updateVariant(index, "quantity", event.target.value)} /></label>
                    <label>Location<select required value={variant.locationId} onChange={(event) => updateVariant(index, "locationId", event.target.value)}>
                      <option value="">Choose location</option>
                      {catalog.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""}</option>)}
                    </select></label>
                  </div>
                  {catalog.barcodeScanningEnabled && (
                    <div className="saas-optional-field">
                      <label className="saas-checkbox"><input type="checkbox" checked={showBarcode} onChange={(event) => {
                        setShowBarcode(event.target.checked);
                        if (!event.target.checked) updateVariant(index, "barcode", "");
                      }} /> Add barcode</label>
                      {showBarcode && <label>Barcode<input maxLength={128} value={variant.barcode} onChange={(event) => updateVariant(index, "barcode", event.target.value)} /></label>}
                    </div>
                  )}
                  {variants.length > 1 && <button type="button" className="text-button" onClick={() => setVariants((current) => current.filter((_, variantIndex) => variantIndex !== index))}>Remove variant</button>}
                </fieldset>
              ))}
              <div className="modal-actions">
                <button className="button" type="button" disabled={busy} onClick={() => setFormOpen(false)}>Cancel</button>
                <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save product"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
