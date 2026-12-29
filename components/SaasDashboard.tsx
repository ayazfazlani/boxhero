"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";

type SalesOverview = {
  store: { id: number; name: string; default_currency: string };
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
};

type DashboardOrder = {
  id: number;
  orderNumber: string;
  status: string;
  currency: string;
  total: number;
  createdAt: string;
  customerName: string | null;
  customerPhone: string | null;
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

const categoryModules: Record<string, string[]> = {
  general_retail: ["Product catalog", "Inventory & locations", "Sales & online orders"],
  clothing: ["Sizes and color variants", "Collections", "Inventory & orders"],
  electronics: ["Serial numbers & warranty", "Product variants", "Inventory & orders"],
  mobile: ["Device service jobs", "Device identifiers", "Parts inventory"],
  pharmacy: ["Batch and expiry tracking", "Prescription workflows", "Inventory & orders"],
  hotel: ["Rooms & availability", "Reservations", "Guest operations"],
  other: ["Configurable product catalog", "Inventory & locations", "Orders"],
};

function currencyLabel(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

function dayLabel(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function SaasDashboard({ user }: { user: SaasUser }) {
  const modules = categoryModules[user.organization.business_category] ?? categoryModules.other;
  const trialEnd = user.organization.trial_ends_at
    ? new Date(user.organization.trial_ends_at).toLocaleDateString()
    : null;
  const { selectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const storeId = selectedStoreId || user.stores[0]?.id || 0;
  const selectedStore = user.stores.find((store) => store.id === storeId);
  const canViewSales = Boolean(
    selectedStore?.permissions.includes("inventory.read") ||
    user.organizationPermissions.includes("inventory.read")
  );
  const [sales, setSales] = useState<SalesOverview | null>(null);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesError, setSalesError] = useState("");
  const [openOrders, setOpenOrders] = useState<DashboardOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    if (!storeId || !canViewSales) {
      setSales(null);
      setSalesLoading(false);
      setSalesError("");
      return;
    }

    const controller = new AbortController();
    setSalesLoading(true);
    setSalesError("");
    setSales(null);
    void fetch(`/api/saas/reports?storeId=${storeId}&period=month`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load sales overview.");
        setSales(result as SalesOverview);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSales(null);
        setSalesError(error instanceof Error ? error.message : "Could not load sales overview.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setSalesLoading(false);
      });

    return () => controller.abort();
  }, [canViewSales, storeId]);

  useEffect(() => {
    if (!storeId || !canViewSales) {
      setOpenOrders([]);
      setOrdersLoading(false);
      setOrdersError("");
      return;
    }

    const controller = new AbortController();
    setOrdersLoading(true);
    setOrdersError("");
    setOpenOrders([]);
    let requestPending = false;
    const loadOpenOrders = () => {
      if (requestPending || controller.signal.aborted) return;
      requestPending = true;
      void fetch(`/api/saas/orders?storeId=${storeId}&filter=open&limit=5`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Could not load open store orders.");
          if (!controller.signal.aborted) {
            setOpenOrders(Array.isArray(result.orders) ? result.orders as DashboardOrder[] : []);
            setOrdersError("");
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setOrdersError(error instanceof Error ? error.message : "Could not load open store orders.");
        })
        .finally(() => {
          requestPending = false;
          if (!controller.signal.aborted) setOrdersLoading(false);
        });
    };
    loadOpenOrders();
    const refreshTimer = window.setInterval(loadOpenOrders, 30_000);

    return () => {
      window.clearInterval(refreshTimer);
      controller.abort();
    };
  }, [canViewSales, storeId]);

  const salesDays = (sales?.dailyTotals ?? []).slice(0, 30).reverse();
  const maxDailySales = Math.max(1, ...salesDays.map((day) => day.totalSales));
  const chartPoints = salesDays.map((day, index) => ({
    ...day,
    x: salesDays.length < 2 ? 350 : 20 + (index * 660) / (salesDays.length - 1),
    y: 126 - (day.totalSales / maxDailySales) * 102,
  }));
  const chartLine = chartPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const chartArea = chartPoints.length
    ? `M ${chartPoints[0].x},140 L ${chartPoints.map((point) => `${point.x},${point.y}`).join(" L ")} L ${chartPoints.at(-1)?.x},140 Z`
    : "";
  const topProducts = [...(sales?.topProducts ?? [])].sort((left, right) => right.revenue - left.revenue);
  const maxProductRevenue = Math.max(1, ...topProducts.map((product) => product.revenue));

  return (
    <div className="saas-shell">
      <header className="saas-header">
        <div>
          <span className="muted">BUSINESS WORKSPACE</span>
          <h1>{user.organization.name}</h1>
          <p>{categoryLabels[selectedStore?.business_category ?? user.organization.business_category] ?? "Business"} · {selectedStore?.default_currency ?? user.organization.default_currency}</p>
        </div>
      </header>
      {salesLoading && <div className="saas-dashboard-loading" role="status">Loading sales overview…</div>}
      {salesError && <p className="notice error" role="alert">{salesError}</p>}
      {sales && (
        <section className="saas-dashboard-overview" aria-label="Sales overview for the last 30 days">
          <div className="saas-dashboard-metrics">
            <article className="saas-card"><span>Total sales</span><strong>{currencyLabel(sales.summary.totalSales, sales.store.default_currency)}</strong><small>Last 30 days</small></article>
            <article className="saas-card"><span>Orders</span><strong>{sales.summary.orderCount.toLocaleString()}</strong><small>Last 30 days</small></article>
            <article className="saas-card"><span>Units sold</span><strong>{sales.summary.unitsSold.toLocaleString()}</strong><small>Last 30 days</small></article>
            <article className="saas-card"><span>Average order</span><strong>{currencyLabel(sales.summary.averageTicket, sales.store.default_currency)}</strong><small>Per completed sale</small></article>
          </div>
          <div className="saas-dashboard-charts">
            <article className="saas-card saas-dashboard-chart-card">
              <div className="saas-dashboard-chart-heading"><div><span className="muted">SALES TREND</span><h2>Daily sales</h2></div><small>Last 30 days</small></div>
              {chartPoints.length ? (
                <>
                  <div className="saas-dashboard-chart" role="img" aria-label={`Daily sales trend across ${chartPoints.length} days`}>
                    <svg viewBox="0 0 700 150" preserveAspectRatio="none" aria-hidden="true">
                      <defs><linearGradient id="saas-sales-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2d9a62" stopOpacity=".2" /><stop offset="100%" stopColor="#2d9a62" stopOpacity="0" /></linearGradient></defs>
                      {[24, 75, 126].map((y) => <line key={y} x1="20" x2="680" y1={y} y2={y} className="saas-dashboard-chart-gridline" />)}
                      <path d={chartArea} fill="url(#saas-sales-fill)" />
                      <polyline points={chartLine} className="saas-dashboard-chart-line" />
                      {chartPoints.map((point) => <circle key={point.date} cx={point.x} cy={point.y} r="3" className="saas-dashboard-chart-dot" />)}
                    </svg>
                  </div>
                  <div className="saas-dashboard-chart-dates">
                    <span>{dayLabel(chartPoints[0].date)}</span>
                    <span>{dayLabel(chartPoints.at(-1)!.date)}</span>
                  </div>
                </>
              ) : (
                <div className="saas-dashboard-chart-empty">Sales activity will appear here when orders are completed.</div>
              )}
            </article>
            <article className="saas-card saas-dashboard-chart-card">
              <div className="saas-dashboard-chart-heading"><div><span className="muted">TOP PRODUCTS</span><h2>Best sellers</h2></div><small>By revenue</small></div>
              {topProducts.length ? (
                <ol className="saas-dashboard-products">
                  {topProducts.map((product) => (
                    <li key={product.productName}>
                      <div><span title={product.productName}>{product.productName}</span><strong>{currencyLabel(product.revenue, sales.store.default_currency)}</strong></div>
                      <div className="saas-dashboard-product-track"><span style={{ width: `${Math.max(3, (product.revenue / maxProductRevenue) * 100)}%` }} /></div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="saas-dashboard-chart-empty">Top products will appear after your first completed sale.</div>
              )}
            </article>
          </div>
        </section>
      )}
      {canViewSales && (
        <section className="saas-card saas-dashboard-orders">
          <div className="saas-dashboard-orders-heading">
            <div><span className="muted">PUBLIC STOREFRONT</span><h2>Open orders</h2></div>
            <Link className="button small" href="/app/orders">View all</Link>
          </div>
          {ordersError && <p className="notice error" role="alert">{ordersError}</p>}
          {ordersLoading ? (
            <p className="saas-dashboard-orders-empty" role="status">Loading open orders…</p>
          ) : openOrders.length ? (
            <div className="saas-dashboard-order-list">
              {openOrders.map((order) => {
                const phone = order.customerPhone?.replace(/\D/g, "") ?? "";
                const whatsappUrl = phone.length >= 8 && phone.length <= 15
                  ? `https://wa.me/${phone}?text=${encodeURIComponent(`Hello ${order.customerName || "there"}, about your order ${order.orderNumber}.`)}`
                  : null;
                return (
                  <article className="saas-dashboard-order-row" key={order.id}>
                    <div><strong>{order.orderNumber}</strong><span>{order.customerName || "Customer"} · {order.status}</span></div>
                    <strong>{currencyLabel(order.total, order.currency)}</strong>
                    {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="saas-dashboard-orders-empty">No open public orders. New storefront requests will appear here.</p>
          )}
        </section>
      )}
      <section className="saas-grid">
        <article className="saas-card">
          <span className="muted">YOUR STORES</span>
          <h2>{user.stores.length} {user.stores.length === 1 ? "store" : "stores"}</h2>
          {user.stores.map((store) => (
            <div className="saas-store" key={store.id}>
              <strong>{store.name}</strong>
              <span>{store.category_name || categoryLabels[store.business_category] || "Business"} · {store.slug}</span>
            </div>
          ))}
        </article>
        <article className="saas-card">
          <span className="muted">CURRENT PLAN</span>
          <h2>{user.organization.plan === "starter" && user.organization.subscription_status === "active"
            ? "Free forever"
            : user.organization.plan}</h2>
          <p>
            {user.organization.subscription_status === "trialing"
              ? `14-day trial${trialEnd ? ` · ends ${trialEnd}` : ""}`
              : user.organization.plan === "starter" && user.organization.subscription_status === "active"
                ? "No expiration date"
                : user.organization.subscription_status}
          </p>
          <p className="muted">
            {user.organizationPermissions.includes("billing.manage")
              ? <>Manage your subscription, payment method, and invoices in <Link href="/app/admin/plans">Plans &amp; billing</Link>.</>
              : "Ask an account owner to manage subscription and billing settings."}
          </p>
        </article>
        <article className="saas-card saas-wide">
          <span className="muted">CATEGORY WORKSPACE</span>
          <h2>{categoryLabels[user.organization.business_category] ?? "Business"} operations</h2>
          <p>Start managing this store’s products, product variants, and location-level stock.</p>
          <div className="saas-modules">
            <Link className="saas-module saas-module-link" href="/app/catalog">Products & inventory</Link>
            <Link className="saas-module saas-module-link" href="/app/transactions">Transactions</Link>
            <Link className="saas-module saas-module-link" href="/app/analytics">Analytics</Link>
            {modules.filter((module) => !["Product catalog", "Inventory & locations"].includes(module)).map((module) => <span className="saas-module" key={module}>{module} · coming next</span>)}
          </div>
        </article>
        <article className="saas-card">
          <span className="muted">OWNER ACCESS</span>
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <p>{user.permissions.length} permissions assigned</p>
        </article>
      </section>
      <p className="saas-footnote">
        Your SaaS account uses the new platform database. The existing inventory app and its data have not been changed.
      </p>
    </div>
  );
}
