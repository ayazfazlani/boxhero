"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";
import { POSReceipt, type POSReceiptData, type POSReceiptItem } from "@/components/POSReceipt";

type Period = "day" | "week" | "month" | "all";

type ReportOrder = {
  id: number;
  orderNumber: string;
  source: string;
  status: string;
  currency: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  createdAt: string;
  locationName: string;
  locationCity: string | null;
  items: POSReceiptItem[];
};

type ReportsPayload = {
  store: { id: number; name: string; default_currency: string };
  autoPrintAllowed: boolean;
  summary: {
    orderCount: number;
    totalSales: number;
    unitsSold: number;
    averageTicket: number;
  };
  topProducts: Array<{
    productName: string;
    unitsSold: number;
    revenue: number;
  }>;
  dailyTotals: Array<{
    date: string;
    orderCount: number;
    totalSales: number;
  }>;
  orders: ReportOrder[];
};

function currencyLabel(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function SaasReports({ user }: { user: SaasUser }) {
  const { selectedStoreId, setSelectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const [storeId, setStoreId] = useState(String(selectedStoreId || user.stores[0]?.id || ""));
  const [period, setPeriod] = useState<Period>("month");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeReceipt, setActiveReceipt] = useState<POSReceiptData | null>(null);
  const activeRequestRef = useRef(0);

  useEffect(() => {
    if (
      selectedStoreId &&
      String(selectedStoreId) !== storeId &&
      user.stores.some((store) => store.id === selectedStoreId)
    ) {
      setStoreId(String(selectedStoreId));
    }
  }, [selectedStoreId, storeId, user.stores]);

  const loadReports = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      setError("Your account does not have an active store yet.");
      return;
    }
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ storeId, period });
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      const response = await fetch(`/api/saas/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (requestId !== activeRequestRef.current) return;
      if (!response.ok) throw new Error(result.error || "Could not load sales reports.");
      setData(result);
    } catch (requestError) {
      if (requestId !== activeRequestRef.current) return;
      setError(requestError instanceof Error ? requestError.message : "Could not load sales reports.");
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [storeId, period, fromDate, toDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  function openReceipt(order: ReportOrder) {
    if (!data) return;
    setActiveReceipt({
      orderId: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      storeName: data.store.name,
      locationName: order.locationName,
      locationCity: order.locationCity,
      cashierName: user.name,
      currency: order.currency || data.store.default_currency,
      subtotal: order.subtotal,
      taxTotal: order.taxTotal,
      total: order.total,
      items: order.items,
    });
  }

  const currency = data?.store.default_currency || "USD";

  return (
    <div className="saas-page-stack">
      <header className="saas-page-header">
        <div>
          <h1>Sales Reports</h1>
          <p>Review POS & storefront bills, revenue totals, top-selling products, and re-print customer receipts.</p>
        </div>
        {user.stores.length > 1 && (
          <label className="saas-inline-field">
            <span>Store</span>
            <select
              value={storeId}
              onChange={(event) => {
                const nextId = Number(event.target.value);
                setStoreId(event.target.value);
                setSelectedStoreId(nextId);
              }}
            >
              {user.stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      <section className="saas-card pos-reports-toolbar">
        <div className="filter-pill-group" role="group" aria-label="Report period">
          {(
            [
              ["day", "Today"],
              ["week", "Last 7 Days"],
              ["month", "Last 30 Days"],
              ["all", "All Time"],
            ] as Array<[Period, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`pill-button${period === key && !fromDate && !toDate ? " active" : ""}`}
              onClick={() => {
                setFromDate("");
                setToDate("");
                setPeriod(key);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="pos-reports-dates">
          <label>
            From
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
        </div>
      </section>

      {error && (
        <div className="saas-alert error" role="alert">
          {error}
        </div>
      )}

      {loading && !data ? (
        <PageContentSkeleton />
      ) : data ? (
        <>
          <section className="saas-kpi-grid">
            <article className="saas-card saas-kpi-card">
              <span>Total Sales</span>
              <strong>{currencyLabel(data.summary.totalSales, currency)}</strong>
              <small>Confirmed & fulfilled bills</small>
            </article>
            <article className="saas-card saas-kpi-card">
              <span>Bills / Orders</span>
              <strong>{data.summary.orderCount}</strong>
              <small>Total transactions in period</small>
            </article>
            <article className="saas-card saas-kpi-card">
              <span>Average Bill</span>
              <strong>{currencyLabel(data.summary.averageTicket, currency)}</strong>
              <small>Per completed sale</small>
            </article>
            <article className="saas-card saas-kpi-card">
              <span>Units Sold</span>
              <strong>{data.summary.unitsSold}</strong>
              <small>Across all billed items</small>
            </article>
          </section>

          <div className="pos-reports-grid">
            <section className="saas-card">
              <div className="saas-card-heading">
                <strong>Top Selling Products</strong>
                <span>By units sold</span>
              </div>
              {!data.topProducts.length ? (
                <div className="saas-empty-state">
                  <strong>No sales in this period</strong>
                  <span>Issue stock or receive storefront orders to see top products.</span>
                </div>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((item) => (
                        <tr key={item.productName}>
                          <td><strong>{item.productName}</strong></td>
                          <td>{item.unitsSold}</td>
                          <td>{currencyLabel(item.revenue, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="saas-card">
              <div className="saas-card-heading">
                <strong>Daily Sales Totals</strong>
                <span>Recent days</span>
              </div>
              {!data.dailyTotals.length ? (
                <div className="saas-empty-state">
                  <strong>No daily totals yet</strong>
                  <span>Sales will appear here by date.</span>
                </div>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Bills</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.dailyTotals.map((day) => (
                        <tr key={day.date}>
                          <td><strong>{day.date}</strong></td>
                          <td>{day.orderCount}</td>
                          <td>{currencyLabel(day.totalSales, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="saas-card">
            <div className="saas-card-heading">
              <strong>Recent Bills & Orders</strong>
              <span>{data.orders.length} records</span>
            </div>
            {!data.orders.length ? (
              <div className="saas-empty-state">
                <strong>No bills found</strong>
                <span>Stock out items in POS to generate a printable bill.</span>
              </div>
            ) : (
              <div className="saas-table-wrap">
                <table className="saas-table">
                  <thead>
                    <tr>
                      <th>Bill #</th>
                      <th>Date</th>
                      <th>Source</th>
                      <th>Location</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((order) => (
                      <tr key={order.id}>
                        <td><strong>{order.orderNumber}</strong></td>
                        <td>{dateLabel(order.createdAt)}</td>
                        <td>
                          <span className="saas-badge">
                            {order.source === "pos" ? "POS" : order.source}
                          </span>
                        </td>
                        <td>{order.locationName}</td>
                        <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                        <td><strong>{currencyLabel(order.total, order.currency || currency)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => openReceipt(order)}
                          >
                            Print Bill
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      <POSReceipt
        receipt={activeReceipt}
        autoPrintAllowed={Boolean(data?.autoPrintAllowed)}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
