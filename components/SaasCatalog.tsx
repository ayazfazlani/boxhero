"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import JsBarcode from "jsbarcode";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";

type Store = SaasUser["stores"][number];
type VariantForm = {
  sku: string;
  barcode: string;
  options: string;
  price: string;
  cost: string;
  quantity: string;
  locationId: string;
};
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
  images: string[];
  status: string;
  category_details: Record<string, string | number | boolean | null>;
  variants: Variant[];
};
type CatalogResponse = {
  store: { name: string; business_category: string; category_name: string; default_currency: string };
  products: Array<Record<string, unknown>>;
  productCategories: string[];
  brandOptions: string[];
  locations: Location[];
  barcodeScanningEnabled: boolean;
  productLimit: number | null;
  productCount: number;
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

export function SaasCatalog({ user }: { user: SaasUser }) {
  const { selectedStoreId, selectedLocationId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const [storeId, setStoreId] = useState(String(selectedStoreId || user.stores[0]?.id || ""));
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [variants, setVariants] = useState<VariantForm[]>([freshVariant()]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [cameraVariantIndex, setCameraVariantIndex] = useState<number | null>(null);
  const [cameraError, setCameraError] = useState("");
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);
  const [labelQuantities, setLabelQuantities] = useState<Record<string, number>>({});
  const [labelError, setLabelError] = useState("");
  const [printLabels, setPrintLabels] = useState<Array<{
    key: string;
    name: string;
    variant: string;
    code: string;
    price: string;
    currency: string;
  }>>([]);
  const [categoryData, setCategoryData] = useState<Record<string, string | boolean>>({
    prescriptionRequired: false,
  });
  const [receiving, setReceiving] = useState<string | null>(null);
  const [receiveQuantity, setReceiveQuantity] = useState("");
  const [receiveError, setReceiveError] = useState("");
  const [receiveBusy, setReceiveBusy] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState("");
  const activeCatalogRequestRef = useRef(0);

  useEffect(() => {
    if (selectedStoreId && String(selectedStoreId) !== storeId &&
        user.stores.some((store) => store.id === selectedStoreId)) {
      setStoreId(String(selectedStoreId));
      setCatalog(null);
      setLoading(true);
      setSelectedProductId("");
      setReceiving(null);
      setCategoryData({ prescriptionRequired: false });
    }
  }, [selectedStoreId, storeId, user.stores]);

  useEffect(() => {
    setCategoryData({ prescriptionRequired: false });
  }, [storeId]);

  useEffect(() => {
    if (!formOpen) setCameraVariantIndex(null);
  }, [formOpen]);

  const selectedStore = useMemo(
    () => user.stores.find((store) => store.id.toString() === storeId),
    [storeId, user.stores]
  );
  const selectedLocation = catalog?.locations.find((location) => String(location.id) === selectedLocationId);
  const defaultLocation = selectedLocation ?? null;

  const loadCatalog = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      setLoadError("Your account does not have an active store yet.");
      return;
    }
    const requestId = ++activeCatalogRequestRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(`/api/saas/catalog?storeId=${encodeURIComponent(storeId)}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (requestId !== activeCatalogRequestRef.current) return;
      if (!response.ok) throw new Error(result.error || "Could not load products.");
      setCatalog(result as CatalogResponse);
    } catch (error) {
      if (requestId !== activeCatalogRequestRef.current) return;
      setLoadError(error instanceof Error ? error.message : "Could not load products.");
      setCatalog(null);
    } finally {
      if (requestId === activeCatalogRequestRef.current) {
        setLoading(false);
      }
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
          images: [],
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
      if (Array.isArray(row.product_images)) {
        const images = row.product_images.filter((image): image is string => typeof image === "string");
        product.images = images.length
          ? images
          : typeof row.featured_image_url === "string" ? [row.featured_image_url] : [];
      }
    }
    return [...grouped.values()];
  }, [catalog?.products]);
  const selectedProduct =
    products.find((product) => product.product_id === selectedProductId) ?? products[0] ?? null;

  const updateVariant = useCallback((index: number, key: keyof VariantForm, value: string) => {
    setVariants((current) => current.map((variant, variantIndex) =>
      variantIndex === index ? { ...variant, [key]: value } : variant
    ));
  }, []);

  function updateCategoryData(key: string, value: string | boolean) {
    setCategoryData((current) => ({ ...current, [key]: value }));
  }

  function prepareLabels(product: Product) {
    setLabelProduct(product);
    setLabelError("");
    setLabelQuantities(Object.fromEntries(
      product.variants.map((variant) => [variant.variant_id, 1])
    ));
  }

  function printProductLabels() {
    if (!labelProduct) return;
    if (!catalog?.barcodeScanningEnabled) {
      setLabelError("Barcode labels are not included in your current plan.");
      return;
    }
    const totalLabels = Object.values(labelQuantities).reduce((total, quantity) => total + quantity, 0);
    if (totalLabels > 500) {
      setLabelError("Print no more than 500 labels at a time.");
      return;
    }
    if (labelProduct.variants.some((variant) => {
      const code = variant.barcode || variant.sku || `ITEM-${variant.variant_id}`;
      return !/^[\x20-\x7e]{1,32}$/.test(code);
    })) {
      setLabelError("Barcodes and SKUs must be 1–32 printable ASCII characters to generate labels.");
      return;
    }
    const labels = labelProduct.variants.flatMap((variant) => {
      const quantity = labelQuantities[variant.variant_id] ?? 0;
      if (quantity < 1) return [];
      const optionLabel = Object.entries(variant.options)
        .map(([key, value]) => `${key}: ${value}`)
        .join(" · ");
      const label = {
        name: labelProduct.name,
        variant: optionLabel,
        code: variant.barcode || variant.sku || `ITEM-${variant.variant_id}`,
        price: variant.price,
        currency: variant.currency,
      };
      return Array.from({ length: quantity }, (_, index) => ({
        ...label,
        key: `${variant.variant_id}-${index}`,
      }));
    });
    if (!labels.length) {
      setLabelError("Choose at least one label to print.");
      return;
    }
    setLabelError("");
    setLabelProduct(null);
    setPrintLabels(labels);
  }

  useEffect(() => {
    if (!printLabels.length) return;
    const clearLabels = () => setPrintLabels([]);
    window.addEventListener("afterprint", clearLabels, { once: true });
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clearLabels);
    };
  }, [printLabels]);

  useEffect(() => {
    if (cameraVariantIndex === null) return;
    const variantIndex = cameraVariantIndex;
    let active = true;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let scannerControls: { stop: () => void } | null = null;

    async function startCamera() {
      if (!catalog?.barcodeScanningEnabled) {
        setCameraError("Barcode scanning is not included in your active plan.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access is not available in this browser. You can enter the barcode or use a USB scanner.");
        return;
      }
      const Detector = (window as Window & {
        BarcodeDetector?: new (options?: { formats: string[] }) => {
          detect(video: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;
      try {
        if (!Detector) {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (!active) return;
          const video = cameraVideoRef.current;
          if (!video) throw new Error("The camera preview could not be started.");
          scannerControls = await new BrowserMultiFormatReader().decodeFromVideoDevice(
            undefined,
            video,
            (result, _error, controls) => {
              if (!active || !result) return;
              updateVariant(variantIndex, "barcode", result.getText());
              controls.stop();
              setCameraVariantIndex(null);
            },
          );
          if (!active) scannerControls.stop();
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = cameraVideoRef.current;
        if (!video) throw new Error("The camera preview could not be started.");
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"],
        });
        const detect = async () => {
          if (!active || !cameraVideoRef.current) return;
          try {
            const result = await detector.detect(cameraVideoRef.current);
            const barcode = result.find((item) => item.rawValue.trim())?.rawValue.trim();
            if (barcode && variantIndex !== null) {
              updateVariant(variantIndex, "barcode", barcode);
              setCameraVariantIndex(null);
              return;
            }
          } catch {
            setCameraError("Could not read a barcode. Keep it centered and try again.");
          }
          if (active) timer = setTimeout(() => void detect(), 180);
        };
        void detect();
      } catch (error) {
        setCameraError(error instanceof Error ? error.message : "Could not access the camera.");
      }
    }

    setCameraError("");
    void startCamera();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      scannerControls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
    };
  }, [cameraVariantIndex, catalog?.barcodeScanningEnabled, updateVariant]);

  async function uploadProductImages(files: FileList | null) {
    if (!files?.length) return;
    if (imageUrls.length + files.length > 10) {
      setFormError("You can add up to 10 product images.");
      return;
    }
    setUploadingImages(true);
    setFormError("");
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.set("storeId", storeId);
        form.set("file", file);
        const response = await fetch("/api/saas/upload", { method: "POST", body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not upload a product image.");
        if (typeof result.url !== "string") throw new Error("The image upload returned an invalid URL.");
        uploadedUrls.push(result.url);
      }
      setImageUrls((current) => [...current, ...uploadedUrls]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not upload product images.");
    } finally {
      setUploadingImages(false);
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      if (editingProductId) {
        const product = products.find((candidate) => candidate.product_id === editingProductId);
        if (!product) throw new Error("This product is no longer available. Refresh and try again.");
        const response = await fetch("/api/saas/catalog", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "product.details.update",
            storeId: Number(storeId),
            productId: Number(editingProductId),
            name,
            brand,
            categoryName: productCategory.trim(),
            imageUrls,
            variants: variants.map((variant, index) => ({
              variantId: Number(product.variants[index]?.variant_id),
              sku: variant.sku,
              price: Number(variant.price),
              cost: Number(variant.cost),
            })),
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not update product.");
        setEditingProductId(null);
        setImageUrls([]);
        setFormOpen(false);
        setNotice("Product details updated.");
        await loadCatalog();
        return;
      }

      const payloadVariants = variants.map((variant) => ({
        sku: variant.sku,
        barcode: variant.barcode,
        options: {},
        price: Number(variant.price),
        cost: Number(variant.cost),
        quantity: Number(variant.quantity),
        locationId: Number(defaultLocation?.id),
      }));
      if (!defaultLocation) {
        throw new Error(catalog?.locations.length
          ? "Choose the current inventory location in the top bar before adding products."
          : "Add an inventory location to this store before adding products.");
      }
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          name,
          brand,
          categoryName: productCategory.trim(),
          imageUrls,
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
      setImageUrls([]);
      setVariants([freshVariant(defaultLocation?.id.toString() ?? "")]);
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

  function editProduct(product: Product) {
    setFormError("");
    setEditingProductId(product.product_id);
    setName(product.name);
    setBrand(product.brand ?? "");
    setProductCategory(product.category_name ?? "");
    setImageUrls(product.images);
    setVariants(product.variants.map((variant) => ({
      sku: variant.sku ?? "",
      barcode: "",
      options: "",
      price: variant.price,
      cost: variant.cost,
      quantity: "0",
      locationId: "",
    })));
    setFormOpen(true);
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Delete "${product.name}" from this store? Its sales and stock history will be kept.`)) return;
    setBusy(true);
    setNotice("");
    setFormError("");
    try {
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.archive",
          storeId: Number(storeId),
          productId: Number(product.product_id),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete product.");
      setSelectedProductId("");
      setNotice("Product deleted. Its sales and stock history are preserved.");
      await loadCatalog();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not delete product.");
    } finally {
      setBusy(false);
    }
  }

  async function receiveStock(variant: Variant) {
    setReceiveBusy(true);
    setReceiveError("");
    try {
      const quantity = Number(receiveQuantity);
      if (!selectedLocationId || !catalog?.locations.some((location) => String(location.id) === selectedLocationId) ||
          !Number.isInteger(quantity) || quantity < 1) {
        throw new Error("Choose a current location in the top bar and enter a positive whole-number quantity.");
      }
      const response = await fetch("/api/saas/inventory/receive", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          locationId: Number(selectedLocationId),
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
          {selectedStore && user.stores.length > 1 && <span className="muted">Current store: {selectedStore.name}</span>}
          {selectedStore?.permissions.includes("catalog.read") && (
            <Link className="button" href="/app/labels">Bulk labels</Link>
          )}
          {selectedStore?.permissions.includes("catalog.manage") && selectedStore.permissions.includes("inventory.manage") && (
            <button className="button primary" onClick={() => {
              setFormError("");
              setEditingProductId(null);
              setName("");
              setBrand("");
              setProductCategory("");
              setImageUrls([]);
              setFormOpen(true);
              setVariants([freshVariant(defaultLocation?.id.toString() ?? "")]);
            }}>Add product</button>
          )}
        </div>
      </header>

      {notice && <div className="notice success" role="status">{notice}</div>}
      {loadError && <div className="notice error" role="alert">{loadError}</div>}
      {loading ? (
        <PageContentSkeleton />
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
                        {product.featured_image_url || product.images[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            className="saas-catalog-product-mark saas-catalog-product-image"
                            src={product.featured_image_url || product.images[0]}
                            alt=""
                          />
                        ) : (
                          <span className="saas-catalog-product-mark">{product.name.slice(0, 1).toUpperCase()}</span>
                        )}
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
                        {selectedProduct.images.length > 0 && (
                          <div className="saas-product-gallery">
                            {selectedProduct.images.map((image, index) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={`${image}-${index}`} src={image} alt={`${selectedProduct.name} ${index + 1}`} />
                            ))}
                          </div>
                        )}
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
                    {selectedStore?.permissions.includes("catalog.manage") && (
                      <div className="saas-product-actions">
                        <button className="button" type="button" onClick={() => editProduct(selectedProduct)}>Edit product</button>
                        <button className="button danger" type="button" disabled={busy} onClick={() => void deleteProduct(selectedProduct)}>Delete product</button>
                      </div>
                    )}
                    {selectedStore?.permissions.includes("inventory.manage") && (
                      <Link className="button saas-adjust-product-link" href="/app/adjust">Adjust stock</Link>
                    )}
                    {catalog.barcodeScanningEnabled && (
                      <button className="button" type="button" onClick={() => prepareLabels(selectedProduct)}>Print labels</button>
                    )}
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
                              setReceiveError("");
                            }}>Receive stock</button>
                          )}
                          {receiving === variant.variant_id && (
                            <div className="saas-receive-form">
                              <span className="saas-receive-location">Receiving at {selectedLocation?.name ?? "the current location from the top bar"}</span>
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
            <header><h2 id="saas-product-title">{editingProductId ? "Edit product" : "Add a product"}</h2><button className="icon-button" disabled={busy} onClick={() => setFormOpen(false)} aria-label="Close">×</button></header>
            {formError && <div className="notice error" role="alert">{formError}</div>}
            <form className="stack" onSubmit={(event) => void createProduct(event)}>
              <div className="form-grid">
                <label>Item name<input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label>Category<input required list="product-category-choices" maxLength={120} value={productCategory} onChange={(event) => setProductCategory(event.target.value)} placeholder="Select or type a category" /></label>
                <datalist id="product-category-choices">{catalog.productCategories.map((choice) => <option key={choice} value={choice} />)}</datalist>
                <label>Brand<input list="product-brand-choices" maxLength={160} value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Select or type a brand" /></label>
                <datalist id="product-brand-choices">{catalog.brandOptions.map((choice) => <option key={choice} value={choice} />)}</datalist>
              </div>
              <label className="saas-image-upload">
                Product images (up to 10)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  multiple
                  disabled={uploadingImages || imageUrls.length >= 10}
                  onChange={(event) => {
                    void uploadProductImages(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
              {uploadingImages && <p role="status">Uploading product images…</p>}
              {!!imageUrls.length && (
                <div className="saas-image-preview-list">
                  {imageUrls.map((url, index) => (
                    <div key={`${url}-${index}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`${name || "Product"} image ${index + 1}`} />
                      <button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => setImageUrls((current) => current.filter((_, imageIndex) => imageIndex !== index))}>×</button>
                    </div>
                  ))}
                </div>
              )}
              {variants.map((variant, index) => (
                <fieldset className="saas-variant-form" key={index}>
                  <legend>{editingProductId ? `Variant ${index + 1}` : "Product details"}</legend>
                  <div className="form-grid">
                    <label>SKU<input maxLength={128} value={variant.sku} onChange={(event) => updateVariant(index, "sku", event.target.value)} placeholder="Leave blank to generate automatically" /></label>
                    <label>Unit cost ({catalog.store.default_currency})<input required min="0" step="0.0001" type="number" value={variant.cost} onChange={(event) => updateVariant(index, "cost", event.target.value)} /></label>
                    <label>Sale price ({catalog.store.default_currency})<input required min="0" step="0.0001" type="number" value={variant.price} onChange={(event) => updateVariant(index, "price", event.target.value)} /></label>
                    {!editingProductId && <label>Starting quantity<input required min="0" max="1000000" step="1" type="number" value={variant.quantity} onChange={(event) => updateVariant(index, "quantity", event.target.value)} /></label>}
                  </div>
                  {!editingProductId && defaultLocation && <p className="saas-auto-location">Stock location: <strong>{defaultLocation.name}{defaultLocation.city ? ` · ${defaultLocation.city}` : ""}</strong> (default for {selectedStore?.name ?? catalog.store.name})</p>}
                  {!editingProductId && !defaultLocation && (
                    <p className="form-error">
                      {catalog?.locations.length
                        ? "Choose the current inventory location in the top bar before adding products."
                        : "Add an inventory location to this store before adding products."}
                    </p>
                  )}
                  {!editingProductId && catalog.barcodeScanningEnabled && (
                    <div className="saas-optional-field">
                      <label>Barcode<input maxLength={128} autoComplete="off" value={variant.barcode} onChange={(event) => updateVariant(index, "barcode", event.target.value)} /></label>
                      <button type="button" className="button" onClick={() => {
                        setCameraError("");
                        setCameraVariantIndex(index);
                      }}>Scan with camera</button>
                      {cameraVariantIndex === index && (
                        <div className="saas-product-camera">
                          <button type="button" className="button" onClick={() => setCameraVariantIndex(null)}>Close camera</button>
                          {cameraError && <p className="notice error" role="alert">{cameraError}</p>}
                          <video ref={cameraVideoRef} muted playsInline />
                        </div>
                      )}
                    </div>
                  )}
                </fieldset>
              ))}
              <div className="modal-actions">
                <button className="button" type="button" disabled={busy} onClick={() => setFormOpen(false)}>Cancel</button>
                <button className="button primary" disabled={busy || uploadingImages}>{busy ? "Saving…" : editingProductId ? "Save changes" : "Save product"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      {labelProduct && (
        <div className="modal-backdrop no-print" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setLabelProduct(null);
        }}>
          <section className="modal-card saas-label-modal" role="dialog" aria-modal="true" aria-labelledby="saas-label-title">
            <header><h2 id="saas-label-title">Print product labels</h2><button className="icon-button" onClick={() => setLabelProduct(null)} aria-label="Close">×</button></header>
            <p>Each label includes a scannable barcode and the variant’s price.</p>
            {labelError && <div className="notice error" role="alert">{labelError}</div>}
            {labelProduct.variants.map((variant) => (
              <label className="saas-label-quantity" key={variant.variant_id}>
                <span><strong>{labelProduct.name}</strong><small>{Object.entries(variant.options).map(([key, value]) => `${key}: ${value}`).join(" · ") || variant.sku || "Default variant"}</small></span>
                <input
                  aria-label={`Labels for ${labelProduct.name}`}
                  type="number"
                  min="0"
                  max="500"
                  value={labelQuantities[variant.variant_id] ?? 0}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isSafeInteger(value) && value >= 0 && value <= 500) {
                      setLabelQuantities((current) => ({ ...current, [variant.variant_id]: value }));
                    }
                  }}
                />
              </label>
            ))}
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setLabelProduct(null)}>Cancel</button>
              <button className="button primary" type="button" onClick={printProductLabels}>Print labels</button>
            </div>
          </section>
        </div>
      )}
      {printLabels.length > 0 && (
        <section className="saas-print-labels" aria-label="Product labels">
          {printLabels.map((label) => (
            <article className="saas-print-label" key={label.key}>
              <strong>{label.name}</strong>
              {label.variant && <span>{label.variant}</span>}
              <svg ref={(element) => {
                if (element) JsBarcode(element, label.code, {
                  format: "CODE128",
                  displayValue: true,
                  fontSize: 11,
                  height: 48,
                  margin: 3,
                  width: 1.5,
                });
              }} />
              <b>{label.currency} {Number(label.price).toFixed(2)}</b>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
