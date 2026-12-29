"use client";

import { useEffect, useState } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";

type PublicOrder = {
  id: number;
  orderNumber: string;
  status: "pending" | "confirmed" | "fulfilled" | "canceled" | "refunded";
  currency: string;
  total: number;
  createdAt: string;
  locationName: string | null;
  locationCity: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  notes: string | null;
  items: Array<{
    productName: string;
    options: Record<string, string>;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};

function currencyLabel(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function customerWhatsAppUrl(order: PublicOrder) {
  const phone = order.customerPhone?.replace(/\D/g, "") ?? "";
  if (phone.length < 8 || phone.length > 15) return null;
  const name = order.customerName?.trim() || "there";
  return `https://wa.me/${phone}?text=${encodeURIComponent(`Hi ${name}, we're following up about your order ${order.orderNumber}.`)}`;
}

export function SaasOrders({ user }: { user: SaasUser }) {
  const { selectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const storeId = selectedStoreId || user.stores[0]?.id || 0;
  const selectedStore = user.stores.find((store) => store.id === storeId);
  const canManageOrders = Boolean(
    user.organizationPermissions.includes("inventory.manage") ||
    selectedStore?.permissions.includes("inventory.manage")
  );
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!storeId) {
      setOrders([]);
      setLoading(false);
      setError("Your account does not have an active store.");
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");
    setOrders([]);
    void fetch(`/api/saas/orders?storeId=${storeId}&filter=${filter}&limit=100`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load public store orders.");
        if (!controller.signal.aborted) {
          setOrders(Array.isArray(result.orders) ? result.orders as PublicOrder[] : []);
        }
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setError(requestError instanceof Error ? requestError.message : "Could not load public store orders.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [filter, refreshKey, storeId]);

  async function updateOrder(order: PublicOrder, action: "confirm" | "fulfill" | "cancel") {
    if (action === "cancel" && !window.confirm(`Cancel ${order.orderNumber} and return its reserved stock?`)) return;
    setBusyOrderId(order.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, orderId: order.id, action }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update this order.");
      setNotice(result.message || "Order updated.");
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update this order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="saas-shell saas-orders-page">
      <header className="saas-header">
        <div>
          <span className="muted">{selectedStore?.name ?? "STORE"} · PUBLIC STOREFRONT</span>
          <h1>Orders</h1>
          <p>Review storefront requests, contact customers, and update fulfillment status.</p>
        </div>
        <button className="button" type="button" disabled={loading} onClick={() => setRefreshKey((current) => current + 1)}>
          Refresh
        </button>
      </header>

      {notice && <div className="notice success" role="status">{notice}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}

      <section className="saas-card saas-orders-card">
        <div className="saas-orders-toolbar">
          <div className="filter-pill-group" role="group" aria-label="Filter public orders">
            <button type="button" className={filter === "open" ? "active" : ""} onClick={() => setFilter("open")}>Open orders</button>
            <button type="button" className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>All orders</button>
          </div>
          <span className="muted">{loading ? "Loading orders…" : `${orders.length} ${orders.length === 1 ? "order" : "orders"}`}</span>
        </div>

        {!loading && !orders.length ? (
          <div className="saas-empty-state saas-orders-empty">
            <strong>{filter === "open" ? "No open public orders" : "No public orders yet"}</strong>
            <span>Orders submitted from your public storefront will appear here.</span>
          </div>
        ) : (
          <div className="saas-orders-list">
            {orders.map((order) => {
              const whatsappUrl = customerWhatsAppUrl(order);
              const isBusy = busyOrderId === order.id;
              return (
                <article className="saas-order-card" key={order.id}>
                  <header className="saas-order-heading">
                    <div><small>ORDER</small><strong>{order.orderNumber}</strong><time>{dateLabel(order.createdAt)}</time></div>
                    <div className="saas-order-total"><strong>{currencyLabel(order.total, order.currency)}</strong><span className={`saas-order-status ${order.status}`}>{order.status}</span></div>
                  </header>

                  <div className="saas-order-customer">
                    <strong>{order.customerName || "Customer"}</strong>
                    {order.customerPhone && <a href={`tel:${order.customerPhone}`}>{order.customerPhone}</a>}
                    {order.customerEmail && <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>}
                    {whatsappUrl && <a className="saas-order-whatsapp" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Message customer on WhatsApp</a>}
                  </div>

                  <div className="saas-order-details">
                    <span><strong>Pickup / delivery:</strong> {[order.locationName, order.locationCity].filter(Boolean).join(" · ") || "—"}</span>
                    {order.notes && <span><strong>Instructions:</strong> {order.notes.replace(/^Delivery instructions:\s*/i, "")}</span>}
                    <ul>
                      {order.items.map((item, index) => {
                        const options = Object.entries(item.options ?? {}).map(([key, value]) => `${key}: ${value}`).join(" · ");
                        return (
                          <li key={`${order.id}-${index}`}>
                            <span>{item.quantity} × {item.productName}{options ? ` · ${options}` : ""}</span>
                            <strong>{currencyLabel(item.lineTotal, order.currency)}</strong>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {canManageOrders && (
                    <div className="saas-order-actions">
                      {order.status === "pending" && (
                        <button className="button primary" disabled={isBusy} onClick={() => void updateOrder(order, "confirm")}>
                          {isBusy ? "Saving…" : "Confirm order"}
                        </button>
                      )}
                      {order.status === "confirmed" && (
                        <button className="button primary" disabled={isBusy} onClick={() => void updateOrder(order, "fulfill")}>
                          {isBusy ? "Saving…" : "Mark fulfilled"}
                        </button>
                      )}
                      {["pending", "confirmed"].includes(order.status) && (
                        <button className="button danger" disabled={isBusy} onClick={() => void updateOrder(order, "cancel")}>
                          Cancel & return stock
                        </button>
                      )}
                    </div>
                  )}
                  {!canManageOrders && ["pending", "confirmed"].includes(order.status) && (
                    <p className="saas-order-readonly">View-only access. Ask an owner for inventory management permission to update orders.</p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
