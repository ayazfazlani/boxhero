"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";
import { POSReceipt, type POSReceiptData } from "@/components/POSReceipt";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";

type Section = "stock-in" | "stock-out" | "adjust" | "transactions" | "analytics" | "summary";
type Location = { id: string | number; name: string; city: string | null };
type Variant = {
  variant_id: string;
  sku: string | null;
  barcode: string | null;
  options: Record<string, string>;
  price: string;
  cost: string;
  currency: string;
  product_id: string;
  product_name: string;
  featured_image_url: string | null;
  category_name: string | null;
  quantity: string;
  stock_by_location: Array<{ locationId: number; locationName: string; quantity: string }>;
};
type Movement = {
  id: string;
  variant_id: string;
  movement_type: string;
  quantity_delta: string;
  unit_cost: string | null;
  reference_type: string | null;
  created_at: string;
  product_name: string;
  sku: string | null;
  options: Record<string, string>;
  location_name: string;
  actor_name: string | null;
};
type ItemAnalytics = {
  variant_id: string;
  product_id: string;
  product_name: string;
  category_name: string | null;
  sku: string | null;
  options: Record<string, string>;
  price: string;
  cost: string;
  currency: string;
  quantity: string;
  stock_in_30d: string;
  stock_out_30d: string;
  adjustments_30d: string;
  movement_days_30d: string;
  stock_in_days_30d: string;
  stock_out_days_30d: string;
  last_movement_at: string | null;
  average_quantity: number;
  inventory_assets: number;
  turnover_ratio: number;
  stock_out_days_estimate: number;
  avg_daily_stock_in: number;
  avg_daily_stock_out: number;
};
type InventoryData = {
  store: { id: number; name: string; default_currency: string };
  locations: Location[];
  variants: Variant[];
  movements: Movement[];
  itemAnalytics: ItemAnalytics[];
  barcodeScanningEnabled: boolean;
  summary: {
    product_count: string;
    units_on_hand: string;
    low_stock_count: string;
    inventory_value: string;
    movement_count: string;
    sold_units_30d: string;
    estimated_sales_30d: string;
    estimated_cogs_30d: string;
    average_daily_units_sold_30d: number;
    stock_cover_days: number | null;
    inventory_turnover_ratio_30d: number | null;
  };
};
type StockHistoryFilter = "today" | "all";
type BarcodeDetectorInstance = {
  detect(video: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
};
type BarcodeDetectorConstructor = new (options?: { formats: string[] }) => BarcodeDetectorInstance;

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorConstructor;
  }
}

const sectionContent: Record<Section, { title: string; description: string }> = {
  "stock-in": { title: "Stock In", description: "Receive products into a store location and record the inventory movement." },
  "stock-out": { title: "Stock Out", description: "Record sold or otherwise issued stock. Quantities cannot exceed available stock." },
  adjust: { title: "Adjust Inventory", description: "Correct a location balance with a positive or negative adjustment." },
  transactions: { title: "Transactions", description: "Review recent receipts, sales, and inventory adjustments." },
  analytics: { title: "Analytics", description: "Review stock levels and inventory value for this store." },
  summary: { title: "Summary", description: "A quick view of products, quantities, low-stock items, and recent activity." },
};

function displayOptions(options: Record<string, string>) {
  return Object.entries(options).map(([key, value]) => `${key}: ${value}`).join(" · ");
}

function quantityLabel(value: string | number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(Number(value));
}

function currencyLabel(amount: string | number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toFixed(2)}`;
  }
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function SaasOperations({
  user,
  section,
}: {
  user: SaasUser;
  section: Section;
}) {
  const { selectedStoreId, setSelectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const [storeId, setStoreId] = useState(String(selectedStoreId || user.stores[0]?.id || ""));
  const [data, setData] = useState<InventoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [variantId, setVariantId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [stockSearch, setStockSearch] = useState("");
  const [selectedForReceive, setSelectedForReceive] = useState<Record<string, number>>({});
  const [selectedForIssue, setSelectedForIssue] = useState<Record<string, number>>({});
  const [historyFilter, setHistoryFilter] = useState<StockHistoryFilter>("today");
  const [transactionSearch, setTransactionSearch] = useState("");
  const [summarySearch, setSummarySearch] = useState("");
  const [summaryStart, setSummaryStart] = useState("");
  const [summaryEnd, setSummaryEnd] = useState("");
  const [analyticsSearch, setAnalyticsSearch] = useState("");
  const [analyticsStart, setAnalyticsStart] = useState("");
  const [analyticsEnd, setAnalyticsEnd] = useState("");
  const [barcodeText, setBarcodeText] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const [selectedMovementId, setSelectedMovementId] = useState("");
  const [receipt, setReceipt] = useState<POSReceiptData | null>(null);
  const [adjustImageUploading, setAdjustImageUploading] = useState(false);
  const [adjustImageError, setAdjustImageError] = useState("");

  // Checkout modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [coCustomerName, setCoCustomerName] = useState("");
  const [coCustomerPhone, setCoCustomerPhone] = useState("");
  const [coDiscountType, setCoDiscountType] = useState<"percent" | "fixed">("percent");
  const [coDiscountValue, setCoDiscountValue] = useState("");
  const [coTaxRate, setCoTaxRate] = useState("0");
  const [coPaymentMethod, setCoPaymentMethod] = useState<"cash" | "card" | "online" | "credit">("cash");
  const [coPaidAmount, setCoPaidAmount] = useState("");
  const [coNotes, setCoNotes] = useState("");

  // Invoices (orders) for stock-out history panel
  type InvoiceRow = {
    id: number;
    orderNumber: string;
    createdAt: string;
    locationName: string;
    currency: string;
    total: number;
    itemCount: number;
    paymentMethod: string;
    status: string;
    receiptData?: POSReceiptData;
  };
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);

  const activeRequestRef = useRef(0);
  const content = sectionContent[section];

  useEffect(() => {
    if (selectedStoreId && String(selectedStoreId) !== storeId &&
        user.stores.some((store) => store.id === selectedStoreId)) {
      setStoreId(String(selectedStoreId));
      setData(null);
      setLoading(true);
      setLocationId("");
      setVariantId("");
      setSelectedForReceive({});
      setSelectedForIssue({});
      setStockSearch("");
      setHistoryFilter("today");
    }
  }, [selectedStoreId, storeId, user.stores]);

  const loadData = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      setError("Your account does not have an active store yet.");
      return;
    }
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ storeId });
      if (section === "analytics") {
        if (analyticsSearch.trim()) params.set("search", analyticsSearch.trim());
        if (analyticsStart) params.set("from", analyticsStart);
        if (analyticsEnd) params.set("to", analyticsEnd);
      }
      const response = await fetch(`/api/saas/inventory?${params.toString()}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (requestId !== activeRequestRef.current) return;
      if (!response.ok) throw new Error(result.error || "Could not load inventory.");
      setData(result as InventoryData);
    } catch (requestError) {
      if (requestId !== activeRequestRef.current) return;
      setError(requestError instanceof Error ? requestError.message : "Could not load inventory.");
      setData(null);
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [storeId, section, analyticsSearch, analyticsStart, analyticsEnd]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (section === "stock-out" && storeId) void loadInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, storeId]);

  useEffect(() => {
    if (data?.locations.length && !locationId) {
      setLocationId(String(data.locations[0].id));
    }
  }, [data, locationId]);

  const needsStockForm = section === "stock-in" || section === "stock-out" || section === "adjust";
  const activeStore = user.stores.find((store) => String(store.id) === storeId);
  const canManage = activeStore?.permissions.includes("inventory.manage") ?? false;
  const filteredVariants = useMemo(() => {
    const search = stockSearch.trim().toLocaleLowerCase();
    if (!search) return data?.variants ?? [];
    return (data?.variants ?? []).filter((variant) => [
      variant.product_name,
      variant.sku ?? "",
      variant.barcode ?? "",
      displayOptions(variant.options),
    ].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [data?.variants, stockSearch]);
  const selectedIssueItems = useMemo(
    () => Object.entries(selectedForIssue)
      .map(([id, selectedQuantity]) => {
        const variant = data?.variants.find((candidate) => String(candidate.variant_id) === id);
        return variant ? { variant, quantity: selectedQuantity } : null;
      })
      .filter((entry): entry is { variant: Variant; quantity: number } => entry !== null),
    [data?.variants, selectedForIssue]
  );
  const selectedReceiveItems = useMemo(
    () => Object.entries(selectedForReceive)
      .map(([id, selectedQuantity]) => {
        const variant = data?.variants.find((candidate) => String(candidate.variant_id) === id);
        return variant ? { variant, quantity: selectedQuantity } : null;
      })
      .filter((entry): entry is { variant: Variant; quantity: number } => entry !== null),
    [data?.variants, selectedForReceive]
  );
  const selectedAdjustVariant = data?.variants.find(
    (variant) => String(variant.variant_id) === variantId
  ) ?? null;
  const adjustmentMovements = (data?.movements ?? [])
    .filter((movement) => movement.movement_type === "adjustment")
    .slice(0, 20);
  const adjustmentCurrentBalance = Number(selectedAdjustVariant?.stock_by_location.find(
    (balance) => String(balance.locationId) === locationId
  )?.quantity ?? 0);
  const adjustmentDelta = Number(quantity);
  const adjustedBalance = quantity && Number.isFinite(adjustmentDelta)
    ? adjustmentCurrentBalance + adjustmentDelta
    : adjustmentCurrentBalance;
  const totalReceiveUnits = selectedReceiveItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalIssueUnits = selectedIssueItems.reduce((sum, item) => sum + item.quantity, 0);

  // Live checkout totals
  const checkoutSubtotal = useMemo(
    () => selectedIssueItems.reduce((sum, { variant, quantity: qty }) => sum + Number(variant.price) * qty, 0),
    [selectedIssueItems]
  );
  const checkoutDiscountAmt = useMemo(() => {
    const dv = Number(coDiscountValue) || 0;
    if (coDiscountType === "percent") return Math.min(checkoutSubtotal, (checkoutSubtotal * dv) / 100);
    return Math.min(checkoutSubtotal, dv);
  }, [checkoutSubtotal, coDiscountType, coDiscountValue]);
  const checkoutTaxAmt = useMemo(() => {
    const taxable = Math.max(0, checkoutSubtotal - checkoutDiscountAmt);
    return (taxable * (Number(coTaxRate) || 0)) / 100;
  }, [checkoutSubtotal, checkoutDiscountAmt, coTaxRate]);
  const checkoutTotal = useMemo(
    () => Number((Math.max(0, checkoutSubtotal - checkoutDiscountAmt) + checkoutTaxAmt).toFixed(2)),
    [checkoutSubtotal, checkoutDiscountAmt, checkoutTaxAmt]
  );
  const checkoutPaid = useMemo(() => {
    if (coPaymentMethod === "credit") return 0;
    if (coPaidAmount === "") return checkoutTotal;
    return Math.max(0, Number(coPaidAmount) || 0);
  }, [coPaymentMethod, coPaidAmount, checkoutTotal]);
  const checkoutChange = useMemo(
    () => Math.max(0, Number((checkoutPaid - checkoutTotal).toFixed(2))),
    [checkoutPaid, checkoutTotal]
  );

  const currency = data?.store.default_currency ?? "PKR";
  const stockInMovements = useMemo(() => {
    const receipts = (data?.movements ?? []).filter((movement) => movement.movement_type === "receipt");
    if (historyFilter === "all") return receipts;
    const today = new Date();
    return receipts.filter((movement) => {
      const date = new Date(movement.created_at);
      return date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate();
    });
  }, [data?.movements, historyFilter]);
  const todayReceipts = (data?.movements ?? []).filter((movement) => {
    if (movement.movement_type !== "receipt") return false;
    const date = new Date(movement.created_at);
    const today = new Date();
    return date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
  });
  const todayReceivedUnits = todayReceipts.reduce(
    (sum, movement) => sum + Number(movement.quantity_delta),
    0
  );
  const filteredMovements = useMemo(() => {
    const search = transactionSearch.trim().toLocaleLowerCase();
    const movements = data?.movements ?? [];
    if (!search) return movements;
    return movements.filter((movement) => [
      movement.product_name,
      movement.sku ?? "",
      displayOptions(movement.options),
      movement.movement_type,
      movement.location_name,
      movement.actor_name ?? "",
    ].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [data?.movements, transactionSearch]);
  const selectedMovement = filteredMovements.find(
    (movement) => String(movement.id) === selectedMovementId
  ) ?? filteredMovements[0] ?? null;
  const stockOutMovements = useMemo(() => {
    const sales = (data?.movements ?? []).filter((movement) => movement.movement_type === "sale");
    if (historyFilter === "all") return sales;
    const today = new Date();
    return sales.filter((movement) => {
      const date = new Date(movement.created_at);
      return date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate();
    });
  }, [data?.movements, historyFilter]);
  const todaySales = (data?.movements ?? []).filter((movement) => {
    if (movement.movement_type !== "sale") return false;
    const date = new Date(movement.created_at);
    const today = new Date();
    return date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
  });
  const todayIssuedUnits = todaySales.reduce(
    (sum, movement) => sum + Math.abs(Number(movement.quantity_delta)),
    0
  );
  function submitBarcode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!barcodeText.trim()) return;
    handleBarcodeScan(barcodeText);
  }

  const handleBarcodeScan = useCallback((rawValue: string) => {
    const barcode = rawValue.trim();
    if (!data?.barcodeScanningEnabled) {
      setFormError("Barcode scanning is not included in your active plan.");
      return false;
    }
    const variant = data.variants.find((candidate) =>
      candidate.barcode?.toLocaleLowerCase() === barcode.toLocaleLowerCase() ||
      candidate.sku?.toLocaleLowerCase() === barcode.toLocaleLowerCase()
    );
    if (!variant) {
      setFormError(`No active product matches barcode or SKU ${barcode}.`);
      return false;
    }
    setFormError("");
    if (section === "stock-in") {
      setSelectedForReceive((current) => ({ ...current, [variant.variant_id]: (current[variant.variant_id] ?? 0) + 1 }));
    } else {
      const available = Number(variant.stock_by_location.find((balance) =>
        String(balance.locationId) === locationId
      )?.quantity ?? 0);
      const selectedQuantity = selectedForIssue[variant.variant_id] ?? 0;
      if (available <= selectedQuantity) {
        setFormError(`No additional stock is available for ${variant.product_name} at this location.`);
        return false;
      }
      setSelectedForIssue((current) => ({ ...current, [variant.variant_id]: (current[variant.variant_id] ?? 0) + 1 }));
    }
    setBarcodeText("");
    setNotice(`${variant.product_name} added by barcode.`);
    return true;
  }, [data, locationId, section, selectedForIssue]);

  useEffect(() => {
    if (!scannerOpen) return;
    let active = true;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let scannerControls: { stop: () => void } | null = null;
    const startCamera = async () => {
      if (!data?.barcodeScanningEnabled) {
        setCameraError("Barcode scanning is not included in your active plan.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access is not available in this browser. You can use a USB or Bluetooth barcode scanner in the scan field.");
        return;
      }
      try {
        if (!window.BarcodeDetector) {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (!active) return;
          const video = videoRef.current;
          if (!video) throw new Error("The camera preview could not be started.");
          scannerControls = await new BrowserMultiFormatReader().decodeFromVideoDevice(
            undefined,
            video,
            (result, _error, controls) => {
              if (!active || !result) return;
              if (handleBarcodeScan(result.getText())) {
                controls.stop();
                setScannerOpen(false);
              }
            },
          );
          if (!active) scannerControls.stop();
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) throw new Error("The camera preview could not be started.");
        video.srcObject = stream;
        await video.play();
        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"],
        });
        const detect = async () => {
          if (!active || !videoRef.current) return;
          try {
            const detections = await detector.detect(videoRef.current);
            const detected = detections.find((result) => result.rawValue.trim());
            if (detected && handleBarcodeScan(detected.rawValue)) {
              setScannerOpen(false);
              return;
            }
          } catch {
            setCameraError("Could not read a barcode. Keep it centered and try again.");
          }
          if (active) timer = setTimeout(() => void detect(), 180);
        };
        void detect();
      } catch (cameraRequestError) {
        setCameraError(cameraRequestError instanceof Error
          ? cameraRequestError.message
          : "Could not access the camera. Check browser camera permissions.");
      }
    };
    setCameraError("");
    void startCamera();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      scannerControls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [data?.barcodeScanningEnabled, handleBarcodeScan, scannerOpen]);

  // Global physical USB / Bluetooth barcode scanner listener
  useEffect(() => {
    let buffer = "";
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      const isBarcodeInput = target && (target as HTMLInputElement).placeholder?.toLowerCase().includes("barcode");

      if (isInput && !isBarcodeInput) {
        return;
      }

      const currentTime = Date.now();
      // Scanners send keys in rapid succession (< 60ms between characters)
      if (currentTime - lastKeyTime > 80) {
        buffer = "";
      }
      lastKeyTime = currentTime;

      if (e.key === "Enter") {
        if (buffer.length >= 3) {
          e.preventDefault();
          handleBarcodeScan(buffer);
          buffer = "";
        }
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleBarcodeScan]);

  function setIssueQuantity(variantId: string, value: string, maximum = 1_000_000) {
    setSelectedForIssue((current) => {
      if (!value.trim()) return { ...current, [variantId]: 0 };
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) return current;
      return { ...current, [variantId]: parsed };
    });
  }

  async function submitStockIn() {
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const items = selectedReceiveItems.map(({ variant, quantity }) => ({
        variantId: Number(variant.variant_id),
        quantity,
      }));
      if (!items.length || items.some((item) => item.quantity < 1)) {
        throw new Error("Select one or more products and enter a positive quantity for each.");
      }
      const response = await fetch("/api/saas/inventory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          locationId: Number(locationId),
          kind: "receipt",
          items,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not receive selected stock.");
      setSelectedForReceive({});
      setNotice(result.message || "Stock received successfully.");
      await loadData();
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "Could not receive selected stock.");
    } finally {
      setBusy(false);
    }
  }

  function openCheckout() {
    setFormError("");
    setNotice("");
    if (!selectedIssueItems.length || selectedIssueItems.some(({ variant, quantity: selectedQuantity }) =>
      selectedQuantity < 1 ||
      selectedQuantity > Number(variant.stock_by_location.find((balance) =>
        String(balance.locationId) === locationId
      )?.quantity ?? 0)
    )) {
      setFormError("Select valid quantities that are available at this location before creating a bill.");
      return;
    }
    setCheckoutOpen(true);
  }

  async function submitStockOut() {
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const items = selectedIssueItems.map(({ variant, quantity }) => ({
        variantId: Number(variant.variant_id),
        quantity,
      }));
      if (!items.length || items.some((item) => item.quantity < 1)) {
        throw new Error("Select one or more products and enter a positive quantity for each.");
      }
      const availableStock = new Map(
        selectedIssueItems.map(({ variant }) => [
          variant.variant_id,
          Number(variant.stock_by_location.find((balance) =>
            String(balance.locationId) === locationId
          )?.quantity ?? 0),
        ])
      );
      if (selectedIssueItems.some(({ variant, quantity: selectedQuantity }) =>
        selectedQuantity > (availableStock.get(variant.variant_id) ?? 0)
      )) {
        throw new Error("One or more quantities exceed the stock available at this location.");
      }
      const response = await fetch("/api/saas/inventory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          locationId: Number(locationId),
          items,
          billing: {
            discountType: coDiscountType,
            discountValue: coDiscountValue === "" ? 0 : Number(coDiscountValue),
            taxRate: coTaxRate === "" ? 0 : Number(coTaxRate),
            paymentMethod: coPaymentMethod,
            paidAmount: coPaymentMethod === "credit" ? 0 : (coPaidAmount === "" ? checkoutTotal : Number(coPaidAmount)),
            customerName: coCustomerName.trim() || "",
            customerPhone: coCustomerPhone.trim() || "",
            notes: coNotes.trim() || "",
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not issue selected stock.");
      setSelectedForIssue({});
      setCheckoutOpen(false);
      setCoCustomerName(""); setCoCustomerPhone(""); setCoDiscountValue("");
      setCoTaxRate("0"); setCoPaymentMethod("cash"); setCoPaidAmount(""); setCoNotes("");
      setNotice(result.message || "Sale completed.");
      if (result.receipt) {
        setReceipt(result.receipt as POSReceiptData);
      }
      void loadInvoices();
      await loadData();
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "Could not issue selected stock.");
    } finally {
      setBusy(false);
    }
  }

  async function loadInvoices() {
    if (!storeId) return;
    setInvoicesLoading(true);
    try {
      const params = new URLSearchParams({ storeId, period: "all" });
      const response = await fetch(`/api/saas/reports?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) return;
      const storeName = result.store?.name ?? "";
      const rows: InvoiceRow[] = (result.orders ?? []).slice(0, 50).map((o: {
        id: number; orderNumber: string; createdAt: string; locationName: string;
        currency: string; total: number; taxTotal: number; subtotal: number;
        discountTotal?: number; taxRate?: number; paymentMethod: string; status: string;
        locationCity?: string | null; cashierName?: string | null;
        customerName?: string | null; customerPhone?: string | null;
        paidAmount?: number; changeAmount?: number; balanceDue?: number; notes?: string | null;
        items: POSReceiptData["items"];
      }) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        createdAt: o.createdAt,
        locationName: o.locationName,
        currency: o.currency,
        total: o.total,
        itemCount: o.items.reduce((s: number, it) => s + it.quantity, 0),
        paymentMethod: o.paymentMethod ?? "cash",
        status: o.status,
        receiptData: {
          orderId: o.id, orderNumber: o.orderNumber, createdAt: o.createdAt,
          storeName, locationName: o.locationName, locationCity: o.locationCity ?? null,
          cashierName: o.cashierName ?? null,
          customerName: o.customerName ?? null, customerPhone: o.customerPhone ?? null,
          currency: o.currency, subtotal: o.subtotal,
          discountTotal: o.discountTotal ?? 0, taxRate: o.taxRate ?? 0,
          taxTotal: o.taxTotal, total: o.total,
          paymentMethod: o.paymentMethod ?? "cash",
          paidAmount: o.paidAmount, changeAmount: o.changeAmount,
          balanceDue: o.balanceDue, notes: o.notes ?? null, items: o.items,
        },
      }));
      setInvoices(rows);
    } finally {
      setInvoicesLoading(false);
    }
  }

  async function updateAdjustProductImage(file: File | null) {
    if (!file || !selectedAdjustVariant) return;
    setAdjustImageUploading(true);
    setAdjustImageError("");
    try {
      const form = new FormData();
      form.set("storeId", storeId);
      form.set("file", file);
      const uploadResponse = await fetch("/api/saas/upload", { method: "POST", body: form });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(uploadResult.error || "Could not upload product image.");
      if (typeof uploadResult.url !== "string") throw new Error("The image upload returned an invalid URL.");

      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.image.update",
          storeId: Number(storeId),
          productId: Number(selectedAdjustVariant.product_id),
          featuredImageUrl: uploadResult.url,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update product image.");
      setData((current) => current ? {
        ...current,
        variants: current.variants.map((variant) =>
          variant.product_id === selectedAdjustVariant.product_id
            ? { ...variant, featured_image_url: uploadResult.url }
            : variant
        ),
      } : current);
      setNotice("Product image updated.");
    } catch (error) {
      setAdjustImageError(error instanceof Error ? error.message : "Could not update product image.");
    } finally {
      setAdjustImageUploading(false);
    }
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const parsedQuantity = Number(quantity);
      if (!Number.isFinite(parsedQuantity) || parsedQuantity === 0) {
        throw new Error("Enter a non-zero quantity.");
      }
      if (section !== "adjust" && parsedQuantity < 0) {
        throw new Error("Enter a positive quantity.");
      }
      if (section === "adjust" && adjustmentCurrentBalance + parsedQuantity < 0) {
        throw new Error("The adjustment cannot reduce stock below zero at this location.");
      }
      const kind = section === "stock-in" ? "receipt"
        : section === "stock-out" ? "sale" : "adjustment";
      const response = await fetch("/api/saas/inventory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          storeId: Number(storeId),
          locationId: Number(locationId),
          variantId: Number(variantId),
          kind,
          quantity: parsedQuantity,
          ...(unitCost === "" ? {} : { unitCost: Number(unitCost) }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save this stock movement.");
      setNotice(`Saved. New balance: ${quantityLabel(result.quantity)}.`);
      setQuantity("");
      setUnitCost("");
      await loadData();
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "Could not save this stock movement.");
    } finally {
      setBusy(false);
    }
  }

  const lowStock = data?.variants.filter((variant) => Number(variant.quantity) <= 5) ?? [];
  const inventorySummary = useMemo(() => {
    if (!data) return [];
    const search = summarySearch.trim().toLowerCase();
    return data.variants
      .filter((variant) => {
        const label = `${variant.product_name} ${variant.sku ?? ""} ${displayOptions(variant.options)}`.toLowerCase();
        return !search || label.includes(search);
      })
      .map((variant) => {
        const movements = data.movements.filter((movement) => {
          if (String(movement.variant_id) !== String(variant.variant_id)) return false;
          const date = String(movement.created_at).slice(0, 10);
          if (summaryStart && date < summaryStart) return false;
          if (summaryEnd && date > summaryEnd) return false;
          return true;
        });
        const stockIn = movements
          .filter((movement) => movement.movement_type === "receipt")
          .reduce((total, movement) => total + Math.abs(Number(movement.quantity_delta)), 0);
        const stockOut = movements
          .filter((movement) => movement.movement_type === "sale")
          .reduce((total, movement) => total + Math.abs(Number(movement.quantity_delta)), 0);
        const lastMovement = movements
          .map((movement) => movement.created_at)
          .sort((a, b) => String(b).localeCompare(String(a)))[0] ?? null;
        return {
          variant,
          stockIn,
          stockOut,
          balance: Number(variant.quantity),
          assetValue: Number(variant.quantity) * Number(variant.cost),
          updated: lastMovement,
        };
      });
  }, [data, summarySearch, summaryStart, summaryEnd]);
  const metricCards = [
    { title: "Products", value: data?.summary.product_count ?? "—" },
    { title: "Units on hand", value: data ? quantityLabel(data.summary.units_on_hand) : "—" },
    { title: "Low-stock variants", value: data?.summary.low_stock_count ?? "—" },
    { title: "Inventory value", value: data ? currencyLabel(data.summary.inventory_value, data.store.default_currency) : "—" },
    ...(section === "analytics" ? [
      { title: "Units sold · 30 days", value: data ? quantityLabel(data.summary.sold_units_30d) : "—" },
      { title: "Estimated sales · 30 days", value: data ? currencyLabel(data.summary.estimated_sales_30d, data.store.default_currency) : "—" },
      { title: "Inventory turnover · 30 days", value: data?.summary.inventory_turnover_ratio_30d === null || !data
        ? "—"
        : `${data.summary.inventory_turnover_ratio_30d.toFixed(2)}×` },
      { title: "Estimated stock cover", value: data?.summary.stock_cover_days === null || !data
        ? "—"
        : `${data.summary.stock_cover_days.toFixed(1)} days` },
    ] : []),
  ];

  return (
    <div className="saas-shell">
      <header className="saas-header">
        <div>
          <h1>{content.title}</h1>
          <p>{content.description}</p>
        </div>
        <div className="saas-catalog-actions">
          {user.stores.length > 1 && (
            <label>Store
              <select value={storeId} onChange={(event) => {
                setStoreId(event.target.value);
                setSelectedStoreId(Number(event.target.value));
                setData(null);
                setLoading(true);
                setLocationId("");
                setVariantId("");
                setSelectedForReceive({});
                setSelectedForIssue({});
                setStockSearch("");
                setTransactionSearch("");
                setSummarySearch("");
                setSummaryStart("");
                setSummaryEnd("");
                setSelectedMovementId("");
                setHistoryFilter("today");
              }}>
                {user.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>
          )}
          <button className="button" onClick={() => void loadData()}>Refresh</button>
        </div>
      </header>
      {notice && <div className="notice success" role="status">{notice}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {formError && <div className="notice error" role="alert">{formError}</div>}
      {scannerOpen && (
        <section className="saas-card saas-barcode-camera">
          <div className="saas-section-heading">
            <div><span className="muted">BARCODE SCANNER</span><h2>Scan a product</h2></div>
            <button type="button" className="button" onClick={() => setScannerOpen(false)}>Close camera</button>
          </div>
          {cameraError && <p className="notice error" role="alert">{cameraError}</p>}
          <video ref={videoRef} className="saas-barcode-video" muted playsInline />
        </section>
      )}
      {loading ? <PageContentSkeleton /> : data && (
        <>
          {section === "summary" && (
            <section className="saas-operations-metrics">
              {metricCards.map((metric) => (
                <article className="saas-card" key={metric.title}>
                  <span className="muted">{metric.title.toUpperCase()}</span>
                  <h2>{metric.value}</h2>
                </article>
              ))}
            </section>
          )}

          {section === "stock-out" && (
            <div className="saas-stock-workflow">
              <section className="saas-card saas-stock-operation-card">
                <div className="saas-stock-card-heading">
                  <div>
                    <strong>Issue stock</strong>
                    <span>Choose items and quantities</span>
                  </div>
                  {selectedIssueItems.length > 0 && canManage && (
                    <button
                      type="button"
                      className="button danger"
                      disabled={busy || selectedIssueItems.some((item) =>
                        item.quantity < 1 ||
                        item.quantity > Number(item.variant.stock_by_location.find((balance) =>
                          String(balance.locationId) === locationId
                        )?.quantity ?? 0)
                      )}
                      onClick={openCheckout}
                    >
                      {busy
                        ? "Processing…"
                        : `Review bill · ${currencyLabel(checkoutTotal, currency)}`}
                    </button>
                  )}
                </div>
                {!canManage ? (
                  <p className="notice error">You have view access only. Ask an owner to grant inventory management permission.</p>
                ) : data.variants.length === 0 ? (
                  <div className="saas-empty-state">
                    <strong>No active product variants</strong>
                    <span>Add products before recording stock out.</span>
                    <Link className="button primary" href="/app/catalog">Open products</Link>
                  </div>
                ) : (
                  <>
                    {selectedIssueItems.length > 0 && (
                      <div className="saas-selected-tray">
                        <div className="saas-selected-heading">
                          <span>Selected for Stock Out ({selectedIssueItems.length})</span>
                          <button
                            type="button"
                            className="text-button danger-text"
                            onClick={() => setSelectedForIssue({})}
                          >
                            Clear selection
                          </button>
                        </div>
                        <div className="saas-selected-items">
                          {selectedIssueItems.map(({ variant, quantity: selectedQuantity }) => {
                            const available = Number(variant.stock_by_location.find((balance) =>
                              String(balance.locationId) === locationId
                            )?.quantity ?? 0);
                            return (
                              <div className="saas-selected-item" key={variant.variant_id}>
                                <span className="saas-selected-info">
                                  <strong>{variant.product_name}</strong>
                                  <small>{variant.sku || displayOptions(variant.options) || "Default variant"} · Available {quantityLabel(available)}</small>
                                </span>
                                <div className="saas-quantity-stepper">
                                <span>Qty</span>
                                <div>
                                <button
                                  type="button"
                                  aria-label={`Decrease ${variant.product_name} quantity`}
                                  disabled={selectedQuantity <= 1}
                                  onClick={() => setIssueQuantity(variant.variant_id, String(selectedQuantity - 1), available)}
                                >−</button>
                                  <input
                                    aria-label={`Selected quantity for ${variant.product_name}`}
                                    type="number"
                                    min="1"
                                    max={available}
                                    step="1"
                                    value={selectedQuantity || ""}
                                    onChange={(event) => setIssueQuantity(variant.variant_id, event.target.value, available)}
                                  />
                                  <button
                                    type="button"
                                    aria-label={`Increase ${variant.product_name} quantity`}
                                    disabled={selectedQuantity >= available}
                                    onClick={() => setIssueQuantity(variant.variant_id, String(selectedQuantity + 1), available)}
                                  >+</button>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="saas-remove-selected"
                                  aria-label={`Remove ${variant.product_name}`}
                                  onClick={() => setSelectedForIssue((current) => {
                                    const next = { ...current };
                                    delete next[variant.variant_id];
                                    return next;
                                  })}
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {data.barcodeScanningEnabled && (
                      <form className="saas-barcode-scan" onSubmit={submitBarcode}>
                        <label>Scan barcode or SKU<input autoFocus autoComplete="off" inputMode="none" value={barcodeText} onChange={(event) => setBarcodeText(event.target.value)} placeholder="Scan or enter barcode or SKU, then press Enter" /></label>
                        <button className="button" type="submit" disabled={!barcodeText.trim()}>Add item</button>
                        <button className="button" type="button" onClick={() => { setCameraError(""); setScannerOpen(true); }}>Use camera</button>
                      </form>
                    )}
                    <div className="saas-stock-filter-row">
                      <span>All Items ({filteredVariants.length})</span>
                      <label className="search-field">
                        <span aria-hidden="true">⌕</span>
                        <input
                          type="search"
                          aria-label="Search products"
                          placeholder="Search name, SKU, or variant"
                          value={stockSearch}
                          onChange={(event) => setStockSearch(event.target.value)}
                        />
                      </label>
                      <label className="saas-stock-location">
                        Location
                        <select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                          {data.locations.map((location) => (
                            <option key={location.id} value={location.id}>
                              {location.name}{location.city ? ` · ${location.city}` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="saas-stock-item-list">
                      {filteredVariants.map((variant) => {
                        const selected = selectedForIssue[variant.variant_id] !== undefined;
                        const available = Number(variant.stock_by_location.find((balance) =>
                          String(balance.locationId) === locationId
                        )?.quantity ?? 0);
                        return (
                          <label
                            className={`saas-stock-option${selected ? " selected" : ""}`}
                            key={variant.variant_id}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              disabled={available < 1}
                              onChange={() => setSelectedForIssue((current) => {
                                const next = { ...current };
                                if (next[variant.variant_id] !== undefined) {
                                  delete next[variant.variant_id];
                                } else {
                                  next[variant.variant_id] = 1;
                                }
                                return next;
                              })}
                            />
                            {variant.featured_image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img className="saas-stock-product-mark saas-stock-product-image" src={variant.featured_image_url} alt="" />
                            ) : (
                              <span className="saas-stock-product-mark">{variant.product_name.slice(0, 1).toUpperCase()}</span>
                            )}
                            <span className="saas-stock-option-name">
                              <strong>{variant.product_name}</strong>
                              <small>
                                {variant.sku || displayOptions(variant.options) || "Default variant"} · Available {quantityLabel(available)}
                              </small>
                            </span>
                            <input
                              aria-label={`Quantity for ${variant.product_name}`}
                              type="number"
                              min="1"
                              max={available}
                              step="1"
                              disabled={!selected || available < 1}
                              value={selected ? selectedForIssue[variant.variant_id] || "" : ""}
                              onChange={(event) => setIssueQuantity(variant.variant_id, event.target.value)}
                            />
                          </label>
                        );
                      })}
                      {!filteredVariants.length && (
                        <div className="saas-empty-state">
                          <strong>No matching products</strong>
                          <span>Try a different product name, SKU, or variant search.</span>
                        </div>
                      )}
                    </div>
                    <div className="saas-stock-card-footer">
                      <span>
                        {canManage
                          ? `${selectedIssueItems.length} ${selectedIssueItems.length === 1 ? "item" : "items"} selected (${totalIssueUnits} units)`
                          : "View-only access"}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          className="button danger"
                          disabled={busy || !selectedIssueItems.length || selectedIssueItems.some((item) =>
                            item.quantity < 1 ||
                            item.quantity > Number(item.variant.stock_by_location.find((balance) =>
                              String(balance.locationId) === locationId
                            )?.quantity ?? 0)
                          )}
                          onClick={openCheckout}
                        >
                          {busy ? "Processing…" : `Review bill · ${currencyLabel(checkoutTotal, currency)}`}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </section>

              <section className="saas-card saas-stock-history-card">
                <div className="saas-stock-history-heading">
                  <div>
                    <strong>Stock-out history</strong>
                    <span>
                      {historyFilter === "today"
                        ? `Showing today’s activity (${stockOutMovements.length})`
                        : `Showing all activity (${stockOutMovements.length})`}
                    </span>
                  </div>
                  <div className="filter-pill-group">
                    <button
                      type="button"
                      className={`pill-button${historyFilter === "today" ? " active" : ""}`}
                      onClick={() => setHistoryFilter("today")}
                    >
                      Today ({todaySales.length})
                    </button>
                    <button
                      type="button"
                      className={`pill-button${historyFilter === "all" ? " active" : ""}`}
                      onClick={() => setHistoryFilter("all")}
                    >
                      All {(data.movements ?? []).filter((movement) => movement.movement_type === "sale").length}
                    </button>
                  </div>
                </div>
                {todayIssuedUnits > 0 && (
                  <div className="saas-today-summary">
                    <span>Today’s Total:</span>
                    <strong>−{quantityLabel(todayIssuedUnits)} units</strong>
                  </div>
                )}
                <div className="saas-stock-history-list">
                  {stockOutMovements.map((movement) => (
                    <div className="saas-stock-history-row" key={movement.id}>
                      <span aria-hidden="true">↙</span>
                      <div>
                        <strong>{movement.product_name}</strong>
                        <small>{movement.location_name} · {dateLabel(movement.created_at)}</small>
                      </div>
                      <b>−{quantityLabel(Math.abs(Number(movement.quantity_delta)))}</b>
                    </div>
                  ))}
                  {!stockOutMovements.length && (
                    <div className="saas-empty-state">
                      <strong>{historyFilter === "today" ? "No transactions today" : "No transactions found"}</strong>
                      <span>
                        {historyFilter === "today"
                          ? "Switch to “All” to view previous activity, or record stock out above."
                          : "Record stock movements to see them here."}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {section === "stock-in" && (
            <div className="saas-stock-workflow saas-equal-workflow">
              <section className="saas-card saas-stock-operation-card">
                <div className="saas-stock-card-heading">
                  <div><strong>Receive stock</strong><span>Choose items and quantities</span></div>
                  {selectedReceiveItems.length > 0 && canManage && (
                    <button
                      type="button"
                      className="button primary"
                      disabled={busy || selectedReceiveItems.some((item) => item.quantity < 1)}
                      onClick={() => void submitStockIn()}
                    >
                      {busy
                        ? "Processing…"
                        : `Receive ${selectedReceiveItems.length} item${selectedReceiveItems.length === 1 ? "" : "s"} (${totalReceiveUnits} units)`}
                    </button>
                  )}
                </div>
                {!canManage ? (
                  <p className="notice error">You have view access only. Ask an owner to grant inventory management permission.</p>
                ) : data.variants.length === 0 ? (
                  <div className="saas-empty-state">
                    <strong>No active product variants</strong>
                    <span>Add products before recording stock in.</span>
                    <Link className="button primary" href="/app/catalog">Open products</Link>
                  </div>
                ) : (
                  <>
                    {selectedReceiveItems.length > 0 && (
                      <div className="saas-selected-tray">
                        <div className="saas-selected-heading">
                          <span>Selected for Stock In ({selectedReceiveItems.length})</span>
                          <button
                            type="button"
                            className="text-button danger-text"
                            onClick={() => setSelectedForReceive({})}
                          >
                            Clear selection
                          </button>
                        </div>
                        <div className="saas-selected-items">
                          {selectedReceiveItems.map(({ variant, quantity: selectedQuantity }) => (
                            <div className="saas-selected-item" key={variant.variant_id}>
                              <span className="saas-selected-info">
                                <strong>{variant.product_name}</strong>
                                <small>{variant.sku || displayOptions(variant.options) || "Default variant"} · Current stock {quantityLabel(variant.stock_by_location.find((balance) => String(balance.locationId) === locationId)?.quantity ?? 0)}</small>
                              </span>
                              <label>
                                Qty
                                <input
                                  aria-label={`Selected receipt quantity for ${variant.product_name}`}
                                  type="number"
                                  min="1"
                                  max="1000000"
                                  step="1"
                                  value={selectedQuantity || ""}
                                  onChange={(event) => setIssueQuantity(variant.variant_id, event.target.value)}
                                />
                              </label>
                              <button
                                type="button"
                                className="saas-remove-selected"
                                aria-label={`Remove ${variant.product_name}`}
                                onClick={() => setSelectedForReceive((current) => {
                                  const next = { ...current };
                                  delete next[variant.variant_id];
                                  return next;
                                })}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {data.barcodeScanningEnabled && (
                      <form className="saas-barcode-scan" onSubmit={submitBarcode}>
                        <label>Scan barcode or SKU<input autoComplete="off" inputMode="none" value={barcodeText} onChange={(event) => setBarcodeText(event.target.value)} placeholder="Scan or enter barcode or SKU, then press Enter" /></label>
                        <button className="button" type="submit" disabled={!barcodeText.trim()}>Add item</button>
                        <button className="button" type="button" onClick={() => { setCameraError(""); setScannerOpen(true); }}>Use camera</button>
                      </form>
                    )}
                    <div className="saas-stock-filter-row">
                      <span>All Items ({filteredVariants.length})</span>
                      <label className="search-field">
                        <span aria-hidden="true">⌕</span>
                        <input
                          type="search"
                          aria-label="Search products"
                          placeholder="Search name, SKU, or variant"
                          value={stockSearch}
                          onChange={(event) => setStockSearch(event.target.value)}
                        />
                      </label>
                      <label className="saas-stock-location">
                        Location
                        <select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                          {data.locations.map((location) => (
                            <option key={location.id} value={location.id}>
                              {location.name}{location.city ? ` · ${location.city}` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="saas-stock-item-list">
                      {filteredVariants.map((variant) => {
                        const selected = selectedForReceive[variant.variant_id] !== undefined;
                        const currentQuantity = Number(variant.stock_by_location.find((balance) =>
                          String(balance.locationId) === locationId
                        )?.quantity ?? 0);
                        return (
                          <label
                            className={`saas-stock-option${selected ? " selected" : ""}`}
                            key={variant.variant_id}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => setSelectedForReceive((current) => {
                                const next = { ...current };
                                if (next[variant.variant_id] !== undefined) delete next[variant.variant_id];
                                else next[variant.variant_id] = 1;
                                return next;
                              })}
                            />
                            {variant.featured_image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img className="saas-stock-product-mark saas-stock-product-image" src={variant.featured_image_url} alt="" />
                            ) : (
                              <span className="saas-stock-product-mark">{variant.product_name.slice(0, 1).toUpperCase()}</span>
                            )}
                            <span className="saas-stock-option-name">
                              <strong>{variant.product_name}</strong>
                              <small>{variant.sku || displayOptions(variant.options) || "Default variant"} · Current stock {quantityLabel(currentQuantity)}</small>
                            </span>
                            <input
                              aria-label={`Receipt quantity for ${variant.product_name}`}
                              type="number"
                              min="1"
                              max="1000000"
                              step="1"
                              disabled={!selected}
                              value={selected ? selectedForReceive[variant.variant_id] || "" : ""}
                              onChange={(event) => {
                                const value = event.target.value;
                                setSelectedForReceive((current) => {
                                  if (!value.trim()) return { ...current, [variant.variant_id]: 0 };
                                  const parsed = Number(value);
                                  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000) return current;
                                  return { ...current, [variant.variant_id]: parsed };
                                });
                              }}
                            />
                          </label>
                        );
                      })}
                      {!filteredVariants.length && (
                        <div className="saas-empty-state">
                          <strong>No matching products</strong>
                          <span>Try a different product name, SKU, or variant search.</span>
                        </div>
                      )}
                    </div>
                    <div className="saas-stock-card-footer">
                      <span>{selectedReceiveItems.length} {selectedReceiveItems.length === 1 ? "item" : "items"} selected ({totalReceiveUnits} units)</span>
                      <button
                        type="button"
                        className="button primary"
                        disabled={busy || !selectedReceiveItems.length || selectedReceiveItems.some((item) =>
                          item.quantity < 1 || item.quantity > 1_000_000
                        )}
                        onClick={() => void submitStockIn()}
                      >
                        {busy ? "Processing…" : "Receive stock"}
                      </button>
                    </div>
                  </>
                )}
              </section>

              <section className="saas-card saas-stock-history-card">
                <div className="saas-stock-history-heading">
                  <div>
                    <strong>Stock-in history</strong>
                    <span>
                      {historyFilter === "today"
                        ? `Showing today’s activity (${stockInMovements.length})`
                        : `Showing all activity (${stockInMovements.length})`}
                    </span>
                  </div>
                  <div className="filter-pill-group">
                    <button
                      type="button"
                      className={`pill-button${historyFilter === "today" ? " active" : ""}`}
                      onClick={() => setHistoryFilter("today")}
                    >
                      Today ({todayReceipts.length})
                    </button>
                    <button
                      type="button"
                      className={`pill-button${historyFilter === "all" ? " active" : ""}`}
                      onClick={() => setHistoryFilter("all")}
                    >
                      All {(data.movements ?? []).filter((movement) => movement.movement_type === "receipt").length}
                    </button>
                  </div>
                </div>
                {todayReceivedUnits > 0 && (
                  <div className="saas-today-summary saas-received-summary">
                    <span>Today’s Total:</span>
                    <strong>+{quantityLabel(todayReceivedUnits)} units</strong>
                  </div>
                )}
                <div className="saas-stock-history-list">
                  {stockInMovements.map((movement) => (
                    <div className="saas-stock-history-row" key={movement.id}>
                      <span aria-hidden="true">↗</span>
                      <div>
                        <strong>{movement.product_name}</strong>
                        <small>{movement.location_name} · {dateLabel(movement.created_at)}</small>
                      </div>
                      <b>+{quantityLabel(movement.quantity_delta)}</b>
                    </div>
                  ))}
                  {!stockInMovements.length && (
                    <div className="saas-empty-state">
                      <strong>{historyFilter === "today" ? "No transactions today" : "No transactions found"}</strong>
                      <span>
                        {historyFilter === "today"
                          ? "Switch to “All” to view previous activity, or record stock in above."
                          : "Record stock movements to see them here."}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {section === "adjust" && (
            <div className="saas-stock-workflow saas-equal-workflow saas-adjust-workflow">
              <section className="saas-card saas-stock-operation-card">
                <div className="saas-stock-card-heading">
                  <div><strong>Select product</strong><span>{filteredVariants.length} active variants</span></div>
                </div>
                <label className="search-field saas-adjust-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    aria-label="Search products to adjust"
                    placeholder="Search name, SKU, or variant"
                    value={stockSearch}
                    onChange={(event) => setStockSearch(event.target.value)}
                  />
                </label>
                <div className="saas-adjust-product-list">
                  {filteredVariants.map((variant) => {
                    const selected = variant.variant_id === variantId;
                    const stockAtLocation = variant.stock_by_location.find(
                      (balance) => String(balance.locationId) === locationId
                    )?.quantity ?? 0;
                    return (
                      <button
                        key={variant.variant_id}
                        type="button"
                        className={`saas-adjust-product${selected ? " selected" : ""}`}
                        onClick={() => {
                          setVariantId(variant.variant_id);
                          setQuantity("");
                          setFormError("");
                        }}
                        aria-pressed={selected}
                      >
                        {variant.featured_image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="saas-stock-product-mark saas-stock-product-image" src={variant.featured_image_url} alt="" />
                        ) : (
                          <span className="saas-stock-product-mark">{variant.product_name.slice(0, 1).toUpperCase()}</span>
                        )}
                        <span className="saas-stock-option-name">
                          <strong>{variant.product_name}</strong>
                          <small>{variant.sku || displayOptions(variant.options) || "Default variant"}</small>
                        </span>
                        <span className="saas-adjust-current-stock">
                          <strong>{quantityLabel(stockAtLocation)}</strong>
                          <small>in stock</small>
                        </span>
                      </button>
                    );
                  })}
                  {!filteredVariants.length && (
                    <div className="saas-empty-state">
                      <strong>{data.variants.length ? "No matching products" : "No active product variants"}</strong>
                      <span>{data.variants.length ? "Try a different search." : "Add products before adjusting inventory."}</span>
                    </div>
                  )}
                </div>
              </section>
              <section className="saas-card saas-adjust-detail-card">
                <div className="saas-stock-card-heading">
                  <div><strong>Adjust inventory</strong><span>Record a positive or negative stock correction</span></div>
                </div>
                {!canManage ? (
                  <p className="notice error saas-adjust-permission">You have view access only. Ask an owner to grant inventory management permission.</p>
                ) : selectedAdjustVariant ? (
                  <form className="saas-adjust-form" onSubmit={(event) => void submitMovement(event)}>
                    <div className="saas-adjust-selected-product">
                      <span className="muted">SELECTED PRODUCT</span>
                      <strong>{selectedAdjustVariant.product_name}</strong>
                      <small>{selectedAdjustVariant.sku || displayOptions(selectedAdjustVariant.options) || "Default variant"}</small>
                    </div>
                    <div className="saas-adjust-image">
                      {selectedAdjustVariant.featured_image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={selectedAdjustVariant.featured_image_url} alt={selectedAdjustVariant.product_name} />
                      ) : (
                        <span className="saas-adjust-image-placeholder">{selectedAdjustVariant.product_name.slice(0, 1).toUpperCase()}</span>
                      )}
                      <label>
                        Product image
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                          disabled={adjustImageUploading}
                          onChange={(event) => {
                            void updateAdjustProductImage(event.target.files?.[0] ?? null);
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {adjustImageUploading && <small>Uploading image…</small>}
                      {adjustImageError && <small className="form-error" role="alert">{adjustImageError}</small>}
                    </div>
                    <label>Location
                      <select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                        {data.locations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name}{location.city ? ` · ${location.city}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>Quantity change
                      <input
                        required
                        type="number"
                        step="0.0001"
                        min={-adjustmentCurrentBalance}
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value)}
                        placeholder="e.g. -2 or 5"
                      />
                      <small>Use a positive number to add stock or a negative number to reduce it.</small>
                    </label>
                    <div className="saas-adjust-balance-preview">
                      <span>Current balance <strong>{quantityLabel(adjustmentCurrentBalance)}</strong></span>
                      <span>New balance <strong>{quantityLabel(adjustedBalance)}</strong></span>
                    </div>
                    <button className="button primary" disabled={busy || !quantity || Number(quantity) === 0 || adjustedBalance < 0}>
                      {busy ? "Saving…" : "Save adjustment"}
                    </button>
                  </form>
                ) : (
                  <div className="saas-empty-state saas-adjust-select-empty">
                    <strong>Select a product</strong>
                    <span>Choose an item from the list to record an inventory correction.</span>
                  </div>
                )}
                <div className="saas-adjust-history">
                  <div className="saas-panel-heading">
                    <strong>Recent adjustments</strong>
                    <span>{adjustmentMovements.length} records</span>
                  </div>
                  <div className="saas-stock-history-list">
                    {adjustmentMovements.map((movement) => (
                      <div className="saas-stock-history-row" key={movement.id}>
                        <span aria-hidden="true">±</span>
                        <div>
                          <strong>{movement.product_name}</strong>
                          <small>{movement.location_name} · {dateLabel(movement.created_at)}</small>
                        </div>
                        <b className={Number(movement.quantity_delta) < 0 ? "saas-quantity-negative" : "saas-quantity-positive"}>
                          {Number(movement.quantity_delta) > 0 ? "+" : ""}{quantityLabel(movement.quantity_delta)}
                        </b>
                      </div>
                    ))}
                    {!adjustmentMovements.length && (
                      <div className="saas-empty-state">
                        <strong>No adjustments recorded</strong>
                        <span>Saved stock corrections will appear here.</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {needsStockForm && section !== "stock-out" && section !== "stock-in" && section !== "adjust" && (
            <section className="saas-card saas-operations-card">
              <div className="saas-section-heading">
                <div><span className="muted">{data.store.name.toUpperCase()}</span><h2>{content.title}</h2></div>
              </div>
              {!canManage ? (
                <p className="notice error">You have view access only. Ask an owner to grant inventory management permission.</p>
              ) : data.variants.length === 0 ? (
                <div className="saas-empty-state">
                  <strong>No active product variants</strong>
                  <span>Add products before recording inventory.</span>
                  <Link className="button primary" href="/app/catalog">Open products</Link>
                </div>
              ) : (
                <form className="saas-movement-form" onSubmit={(event) => void submitMovement(event)}>
                  <label>Product / variant<select required value={variantId} onChange={(event) => setVariantId(event.target.value)}>
                    <option value="">Choose product</option>
                    {data.variants.map((variant) => (
                      <option key={variant.variant_id} value={variant.variant_id}>
                        {variant.product_name}{displayOptions(variant.options) ? ` · ${displayOptions(variant.options)}` : ""}{variant.sku ? ` · ${variant.sku}` : ""}
                      </option>
                    ))}
                  </select></label>
                  <label>Location<select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                    {data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""}</option>)}
                  </select></label>
                  <label>{section === "adjust" ? "Quantity change (+ or −)" : "Quantity"}<input required type="number" step="0.0001" min={section === "adjust" ? undefined : "0.0001"} value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder={section === "adjust" ? "e.g. -2 or 5" : "Enter quantity"} /></label>
                  <button className="button primary" disabled={busy || !variantId || !locationId}>{busy ? "Saving…" : "Save movement"}</button>
                </form>
              )}
            </section>
          )}

          {(section === "analytics" || section === "summary") && (
            <section className="saas-card saas-operations-card">
              <div className="saas-section-heading"><div><span className="muted">STOCK ALERTS</span><h2>Low stock</h2></div><Link className="button" href="/app/catalog">Manage products</Link></div>
              {!lowStock.length ? <div className="saas-empty-state"><strong>No low-stock products</strong><span>Items with five or fewer units are shown here.</span></div> : (
                <div className="saas-table-wrap saas-inventory-table-wrap"><table className="saas-table saas-inventory-table"><thead><tr><th>Product</th><th>Variant</th><th>On hand</th><th>Cost value</th></tr></thead><tbody>
                  {lowStock.map((variant) => <tr key={variant.variant_id}>
                    <td>{variant.product_name}{variant.sku ? <small>{variant.sku}</small> : null}</td>
                    <td>{displayOptions(variant.options) || "Default"}</td>
                    <td><strong className="saas-low-stock">{quantityLabel(variant.quantity)}</strong></td>
                    <td>{currencyLabel(Number(variant.quantity) * Number(variant.cost), variant.currency)}</td>
                  </tr>)}
                </tbody></table></div>
              )}
            </section>
          )}
          {section === "analytics" && (
            <section className="saas-card saas-operations-card">
              <div className="saas-section-heading">
                <div><span className="muted">ITEM PERFORMANCE</span><h2>Stock movement and turnover</h2></div>
                <span className="muted">Based on current filters</span>
              </div>
              <div className="saas-summary-filters">
                <label className="search-field">
                  <span aria-hidden="true">⌕</span>
                  <input type="search" aria-label="Filter analytics by item" placeholder="Search item or SKU" value={analyticsSearch} onChange={(event) => setAnalyticsSearch(event.target.value)} />
                </label>
                <label>From<input type="date" value={analyticsStart} onChange={(event) => setAnalyticsStart(event.target.value)} /></label>
                <label>To<input type="date" value={analyticsEnd} onChange={(event) => setAnalyticsEnd(event.target.value)} /></label>
              </div>
              {!data.itemAnalytics.length ? (
                <div className="saas-empty-state"><strong>No item analytics</strong><span>Add active products to see item-level movement details.</span></div>
              ) : (
                <div className="saas-table-wrap saas-inventory-table-wrap">
                  <table className="saas-table saas-inventory-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Current Qty</th>
                        <th>Inventory Assets</th>
                        <th>Avg Quantity</th>
                        <th>Turnover Ratio</th>
                        <th>Stock Out Days</th>
                        <th>Total In</th>
                        <th>Total Out</th>
                        <th>Avg Daily In</th>
                        <th>Avg Daily Out</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.itemAnalytics.map((item) => (
                        <tr key={item.variant_id}>
                          <td>
                            {item.product_name}
                            <small>{item.category_name || "Uncategorized"} · {item.sku || displayOptions(item.options) || "Default variant"}</small>
                          </td>
                          <td><strong>{quantityLabel(item.quantity)}</strong></td>
                          <td>{currencyLabel(item.inventory_assets, item.currency)}</td>
                          <td>{Number(item.average_quantity).toFixed(2)}</td>
                          <td>{Number(item.turnover_ratio).toFixed(2)}×</td>
                          <td>{quantityLabel(item.stock_out_days_estimate)}</td>
                          <td>{quantityLabel(item.stock_in_30d)}</td>
                          <td>{quantityLabel(item.stock_out_30d)}</td>
                          <td>{Number(item.avg_daily_stock_in).toFixed(2)}</td>
                          <td>{Number(item.avg_daily_stock_out).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {section === "transactions" && (
            <div className="saas-transaction-browser">
              <section className="saas-card saas-transaction-list-card">
                <div className="saas-stock-history-heading">
                  <div>
                    <strong>Transaction List</strong>
                    <span>{filteredMovements.length} records</span>
                  </div>
                </div>
                <label className="search-field saas-transaction-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    aria-label="Search transactions"
                    placeholder="Search product, type, location, or user"
                    value={transactionSearch}
                    onChange={(event) => setTransactionSearch(event.target.value)}
                  />
                </label>
                <div className="saas-transaction-list">
                  {filteredMovements.map((movement) => (
                    <button
                      type="button"
                      key={movement.id}
                      className={`saas-transaction-row${String(movement.id) === String(selectedMovement?.id) ? " selected" : ""}`}
                      onClick={() => setSelectedMovementId(String(movement.id))}
                      aria-pressed={String(movement.id) === String(selectedMovement?.id)}
                    >
                      <span className={`saas-transaction-icon ${movement.movement_type}`}>
                        {movement.movement_type === "receipt" ? "↗" : movement.movement_type === "sale" ? "↙" : "±"}
                      </span>
                      <span className="saas-transaction-copy">
                        <strong>{movement.product_name}</strong>
                        <small>{movement.movement_type.replaceAll("_", " ")} · {movement.location_name}</small>
                      </span>
                      <span className="saas-transaction-amount">
                        <strong className={Number(movement.quantity_delta) < 0 ? "saas-quantity-negative" : "saas-quantity-positive"}>
                          {Number(movement.quantity_delta) > 0 ? "+" : ""}{quantityLabel(movement.quantity_delta)}
                        </strong>
                        <small>{dateLabel(movement.created_at)}</small>
                      </span>
                    </button>
                  ))}
                  {!filteredMovements.length && (
                    <div className="saas-empty-state">
                      <strong>{transactionSearch ? "No matching transactions" : "No transactions found"}</strong>
                      <span>{transactionSearch ? "Try changing the search." : "Record stock movements to see them here."}</span>
                    </div>
                  )}
                </div>
              </section>
              <section className="saas-card saas-transaction-detail-card">
                <div className="saas-stock-history-heading">
                  <div><strong>Transaction Details</strong></div>
                </div>
                {selectedMovement ? (
                  <div className="saas-transaction-detail">
                    <div className="saas-transaction-detail-product">
                      <span className={`saas-transaction-icon ${selectedMovement.movement_type}`}>
                        {selectedMovement.movement_type === "receipt" ? "↗" : selectedMovement.movement_type === "sale" ? "↙" : "±"}
                      </span>
                      <div>
                        <strong>{selectedMovement.product_name}</strong>
                        <small>{selectedMovement.sku || displayOptions(selectedMovement.options) || "Default variant"}</small>
                      </div>
                    </div>
                    <dl>
                      <dt>Type</dt><dd><span className={`saas-movement-badge ${selectedMovement.movement_type}`}>{selectedMovement.movement_type.replaceAll("_", " ")}</span></dd>
                      <dt>Item Name</dt><dd>{selectedMovement.product_name}</dd>
                      <dt>Variant</dt><dd>{displayOptions(selectedMovement.options) || "Default variant"}</dd>
                      <dt>Quantity</dt><dd className={Number(selectedMovement.quantity_delta) < 0 ? "saas-quantity-negative" : "saas-quantity-positive"}>{Number(selectedMovement.quantity_delta) > 0 ? "+" : ""}{quantityLabel(selectedMovement.quantity_delta)}</dd>
                      <dt>Unit Cost</dt><dd>{selectedMovement.unit_cost === null ? "—" : currencyLabel(selectedMovement.unit_cost, data.store.default_currency)}</dd>
                      <dt>Location</dt><dd>{selectedMovement.location_name}</dd>
                      <dt>Processed By</dt><dd>{selectedMovement.actor_name ?? "System"}</dd>
                      <dt>Date</dt><dd>{dateLabel(selectedMovement.created_at)}</dd>
                      <dt>Reference</dt><dd>{selectedMovement.reference_type?.replaceAll("_", " ") || "Manual"}</dd>
                    </dl>
                  </div>
                ) : (
                  <div className="saas-empty-state saas-transaction-empty">
                    <strong>{transactionSearch ? "No transaction selected" : "Select a transaction"}</strong>
                    <span>Choose an entry from the list to view its details.</span>
                  </div>
                )}
              </section>
            </div>
          )}

          {section === "summary" && (
            <section className="saas-card saas-operations-card">
              <div className="saas-section-heading">
                <div><span className="muted">INVENTORY SUMMARY</span><h2>Item balances</h2></div>
                <span className="muted">Filter by item and analytics date</span>
              </div>
              <div className="saas-summary-filters">
                <label className="search-field">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    aria-label="Filter inventory summary by item"
                    placeholder="Search item, SKU, or variant"
                    value={summarySearch}
                    onChange={(event) => setSummarySearch(event.target.value)}
                  />
                </label>
                <label>From<input type="date" value={summaryStart} onChange={(event) => setSummaryStart(event.target.value)} /></label>
                <label>To<input type="date" value={summaryEnd} onChange={(event) => setSummaryEnd(event.target.value)} /></label>
              </div>
              {!inventorySummary.length ? (
                <div className="saas-empty-state"><strong>No items found</strong><span>Adjust the item or date filter.</span></div>
              ) : (
                <div className="saas-table-wrap saas-inventory-table-wrap">
                  <table className="saas-table saas-inventory-table">
                    <thead><tr><th>Item</th><th>Stock in</th><th>Stock out</th><th>Balance</th><th>Asset value</th><th>Updated</th></tr></thead>
                    <tbody>
                      {inventorySummary.map(({ variant, stockIn, stockOut, balance, assetValue, updated }) => (
                        <tr key={variant.variant_id}>
                          <td><strong>{variant.product_name}</strong>{variant.sku ? <small>{variant.sku}</small> : null}</td>
                          <td>{quantityLabel(stockIn)}</td>
                          <td>{quantityLabel(stockOut)}</td>
                          <td><strong>{quantityLabel(balance)}</strong></td>
                          <td>{currencyLabel(assetValue, variant.currency)}</td>
                          <td>{updated ? dateLabel(updated) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
      {checkoutOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setCheckoutOpen(false);
        }}>
          <section className="modal-card saas-checkout-modal" role="dialog" aria-modal="true" aria-labelledby="saas-checkout-title">
            <header>
              <h2 id="saas-checkout-title">Review bill before stock out</h2>
              <button type="button" className="icon-button" disabled={busy} onClick={() => setCheckoutOpen(false)} aria-label="Close bill">×</button>
            </header>
            <form onSubmit={(event) => { event.preventDefault(); void submitStockOut(); }}>
              <div className="saas-checkout-lines">
                {selectedIssueItems.map(({ variant, quantity: itemQuantity }) => (
                  <div className="saas-checkout-line" key={variant.variant_id}>
                    <span><strong>{variant.product_name}</strong><small>{itemQuantity} × {currencyLabel(variant.price, currency)}</small></span>
                    <strong>{currencyLabel(Number(variant.price) * itemQuantity, currency)}</strong>
                  </div>
                ))}
              </div>
              <div className="saas-checkout-quick-total">
                <span>Total</span><strong>{currencyLabel(checkoutTotal, currency)}</strong>
              </div>
              <details className="saas-checkout-optional">
                <summary>Add customer, discount, tax, or payment details <span>(optional)</span></summary>
                <div className="saas-checkout-fields">
                  <label>Customer name<input maxLength={120} value={coCustomerName} onChange={(event) => setCoCustomerName(event.target.value)} /></label>
                  <label>Customer phone<input maxLength={40} value={coCustomerPhone} onChange={(event) => setCoCustomerPhone(event.target.value)} /></label>
                  <label>Discount type<select value={coDiscountType} onChange={(event) => setCoDiscountType(event.target.value as "percent" | "fixed")}><option value="percent">Percent</option><option value="fixed">Fixed amount</option></select></label>
                  <label>Discount {coDiscountType === "percent" ? "(%)" : `(${currency})`}<input type="number" min="0" max={coDiscountType === "percent" ? 100 : undefined} step="0.01" value={coDiscountValue} onChange={(event) => setCoDiscountValue(event.target.value)} /></label>
                  <label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={coTaxRate} onChange={(event) => setCoTaxRate(event.target.value)} /></label>
                  <label>Payment method<select value={coPaymentMethod} onChange={(event) => setCoPaymentMethod(event.target.value as typeof coPaymentMethod)}><option value="cash">Cash</option><option value="card">Card</option><option value="online">Online</option><option value="credit">Credit</option></select></label>
                  <label>Amount paid ({currency})<input type="number" min="0" step="0.01" disabled={coPaymentMethod === "credit"} value={coPaymentMethod === "credit" ? 0 : coPaidAmount} placeholder={checkoutTotal.toFixed(2)} onChange={(event) => setCoPaidAmount(event.target.value)} /></label>
                  <label className="saas-checkout-notes">Notes<input maxLength={400} value={coNotes} onChange={(event) => setCoNotes(event.target.value)} /></label>
                </div>
                <dl className="saas-checkout-totals">
                  <div><dt>Subtotal</dt><dd>{currencyLabel(checkoutSubtotal, currency)}</dd></div>
                  <div><dt>Discount</dt><dd>−{currencyLabel(checkoutDiscountAmt, currency)}</dd></div>
                  <div><dt>Tax</dt><dd>{currencyLabel(checkoutTaxAmt, currency)}</dd></div>
                  <div className="saas-checkout-total"><dt>Total</dt><dd>{currencyLabel(checkoutTotal, currency)}</dd></div>
                  <div><dt>Amount due</dt><dd>{currencyLabel(Math.max(0, checkoutTotal - checkoutPaid), currency)}</dd></div>
                  <div><dt>Change</dt><dd>{currencyLabel(checkoutChange, currency)}</dd></div>
                </dl>
              </details>
              {formError && <p className="notice error" role="alert">{formError}</p>}
              <div className="modal-actions">
                <button type="button" className="button" disabled={busy} onClick={() => setCheckoutOpen(false)}>Cancel</button>
                <button type="submit" className="button primary" disabled={busy || !selectedIssueItems.length}>
                  {busy ? "Creating bill…" : `Create bill & issue stock · ${currencyLabel(checkoutTotal, currency)}`}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      <POSReceipt
        receipt={receipt}
        autoPrintAllowed={Boolean(data?.barcodeScanningEnabled)}
        onClose={() => setReceipt(null)}
      />
    </div>
  );
}
