"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import JsBarcode from "jsbarcode";
import type { SaasUser } from "@/lib/saas-auth";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";

type LabelVariant = {
  variant_id: string;
  product_name: string;
  sku: string | null;
  barcode: string | null;
  options: Record<string, string>;
  price: string;
  currency: string;
};

type LabelsResponse = {
  store: { id: string; name: string; default_currency: string };
  variants: LabelVariant[];
};

type PrintableLabel = {
  key: string;
  name: string;
  variant: string;
  code: string;
  price: string;
  currency: string;
};

export function SaasBulkLabels({ user }: { user: SaasUser }) {
  const { selectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const [data, setData] = useState<LabelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [planLocked, setPlanLocked] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [printError, setPrintError] = useState("");
  const [printLabels, setPrintLabels] = useState<PrintableLabel[]>([]);
  const storeId = String(selectedStoreId || user.stores[0]?.id || "");

  const loadLabels = useCallback(async (signal: AbortSignal) => {
    if (!storeId) {
      setLoading(false);
      setError("Your account does not have an active store yet.");
      return;
    }
    setLoading(true);
    setError("");
    setPlanLocked(false);
    try {
      const response = await fetch(`/api/saas/labels?storeId=${encodeURIComponent(storeId)}`, {
        cache: "no-store",
        signal,
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 402) {
          setPlanLocked(true);
          setData(null);
          return;
        }
        throw new Error(result.error || "Could not load product labels.");
      }
      setData(result as LabelsResponse);
      setSelected({});
    } catch (requestError) {
      if (signal.aborted) return;
      setError(requestError instanceof Error ? requestError.message : "Could not load product labels.");
      setData(null);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadLabels(controller.signal);
    return () => controller.abort();
  }, [loadLabels]);

  const filteredVariants = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return data?.variants ?? [];
    return (data?.variants ?? []).filter((variant) => {
      const optionText = Object.entries(variant.options ?? {})
        .map(([key, value]) => `${key}: ${value}`)
        .join(" ");
      return [
        variant.product_name,
        variant.sku ?? "",
        variant.barcode ?? "",
        optionText,
      ].some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [data?.variants, search]);

  const labelCount = Object.values(selected).reduce((total, quantity) => total + quantity, 0);

  function printSelectedLabels() {
    if (!data) return;
    const total = Object.values(selected).reduce((sum, quantity) => sum + quantity, 0);
    if (total < 1) {
      setPrintError("Select products and label quantities to print.");
      return;
    }
    if (total > 500) {
      setPrintError("Print no more than 500 labels at a time.");
      return;
    }

    const selectedVariants = data.variants.filter((variant) => selected[variant.variant_id] > 0);
    if (selectedVariants.some((variant) =>
      !/^[\x20-\x7e]{1,32}$/.test(variant.barcode || variant.sku || `ITEM-${variant.variant_id}`)
    )) {
      setPrintError("Selected barcodes and SKUs must be 1–32 printable ASCII characters.");
      return;
    }

    const labels = selectedVariants.flatMap((variant) => {
      const quantity = selected[variant.variant_id] ?? 0;
      const optionText = Object.entries(variant.options ?? {})
        .map(([key, value]) => `${key}: ${value}`)
        .join(" · ");
      const label = {
        name: variant.product_name,
        variant: optionText,
        code: variant.barcode || variant.sku || `ITEM-${variant.variant_id}`,
        price: variant.price,
        currency: variant.currency || data.store.default_currency,
      };
      return Array.from({ length: quantity }, (_, index) => ({
        ...label,
        key: `${variant.variant_id}-${index}`,
      }));
    });
    setPrintError("");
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

  function toggleVariant(variantId: string) {
    setSelected((current) => {
      const next = { ...current };
      if (next[variantId]) delete next[variantId];
      else next[variantId] = 1;
      return next;
    });
  }

  function toggleVisibleVariants() {
    setSelected((current) => {
      const next = { ...current };
      const allSelected = filteredVariants.length > 0 &&
        filteredVariants.every((variant) => next[variant.variant_id] > 0);
      for (const variant of filteredVariants) {
        if (allSelected) delete next[variant.variant_id];
        else if (!next[variant.variant_id]) next[variant.variant_id] = 1;
      }
      return next;
    });
  }

  function setQuantity(variantId: string, value: string) {
    const quantity = Number(value);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 500) return;
    setSelected((current) => ({ ...current, [variantId]: quantity }));
  }

  return (
    <div className="saas-shell">
      <header className="saas-header">
        <div>
          <h1>Bulk product labels</h1>
          <p>Select products, set how many labels to print, and print them together.</p>
        </div>
        {data && user.stores.length > 1 && (
          <div className="saas-catalog-actions"><span className="muted">Current store: {data.store.name}</span></div>
        )}
      </header>

      {error && <div className="notice error" role="alert">{error}</div>}
      {planLocked && (
        <section className="saas-card saas-label-plan-locked">
          <strong>Bulk labels aren’t included in your current plan</strong>
          <p>Barcode scanning and barcode label printing require a plan with the barcode scanning feature enabled.</p>
          <Link className="button primary" href="/pricing">View plans</Link>
        </section>
      )}
      {loading ? (
        <PageContentSkeleton />
      ) : data && (
        <section className="saas-card saas-bulk-label-card">
          <div className="saas-section-heading">
            <div><span className="muted">{data.store.name}</span><h2>Choose products</h2></div>
            <button type="button" className="button primary" disabled={!labelCount || labelCount > 500} onClick={printSelectedLabels}>
              Print {labelCount || ""} label{labelCount === 1 ? "" : "s"}
            </button>
          </div>
          {printError && <div className="notice error" role="alert">{printError}</div>}
          <div className="saas-label-toolbar">
            <label className="search-field">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                aria-label="Search products for labels"
                placeholder="Search product, SKU, or barcode"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <button type="button" className="button" disabled={!filteredVariants.length} onClick={toggleVisibleVariants}>
              {filteredVariants.length > 0 && filteredVariants.every((variant) => selected[variant.variant_id] > 0)
                ? "Clear visible"
                : "Select visible"}
            </button>
            <button type="button" className="text-button" disabled={!labelCount} onClick={() => setSelected({})}>Clear selection</button>
          </div>
          {!filteredVariants.length ? (
            <div className="saas-empty-state">
              <strong>{data.variants.length ? "No matching products" : "No active products"}</strong>
              <span>{data.variants.length ? "Try another search." : "Create products before printing labels."}</span>
            </div>
          ) : (
            <div className="saas-bulk-label-list">
              {filteredVariants.map((variant) => {
                const checked = Boolean(selected[variant.variant_id]);
                const options = Object.entries(variant.options ?? {})
                  .map(([key, value]) => `${key}: ${value}`)
                  .join(" · ");
                return (
                  <label className={`saas-bulk-label-row${checked ? " selected" : ""}`} key={variant.variant_id}>
                    <input
                      type="checkbox"
                      checked={checked}
                      aria-label={`Select labels for ${variant.product_name}`}
                      onChange={() => toggleVariant(variant.variant_id)}
                    />
                    <span className="saas-bulk-label-copy">
                      <strong>{variant.product_name}</strong>
                      <small>{options ? `${options} · ` : ""}{variant.sku ? `SKU ${variant.sku}` : ""}{variant.barcode ? `${variant.sku ? " · " : ""}Barcode ${variant.barcode}` : ""}</small>
                      <small>{variant.currency || data.store.default_currency} {Number(variant.price).toFixed(2)}</small>
                    </span>
                    <span className="saas-bulk-label-code">{variant.barcode || variant.sku || `ITEM-${variant.variant_id}`}</span>
                    <span className="saas-bulk-label-qty">
                      Qty
                      <input
                        type="number"
                        aria-label={`Label quantity for ${variant.product_name}`}
                        min="1"
                        max="500"
                        disabled={!checked}
                        value={checked ? selected[variant.variant_id] : ""}
                        onChange={(event) => setQuantity(variant.variant_id, event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                      />
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="saas-bulk-label-footer">
            <span>{Object.keys(selected).length} products selected · {labelCount} labels</span>
            <button type="button" className="button primary" disabled={!labelCount || labelCount > 500} onClick={printSelectedLabels}>
              Print selected labels
            </button>
          </div>
        </section>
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
