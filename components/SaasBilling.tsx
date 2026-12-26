"use client";

import { useCallback, useEffect, useState } from "react";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";

type PlanPrice = { stripePriceId: string; currency: string; interval: "month" | "year" };
type Plan = {
  id: string;
  key: string;
  name: string;
  description: string;
  monthly_price: string;
  yearly_price: string | null;
  currency: string;
  featured: boolean;
  features: Array<{ key: string; enabled: boolean; limit: number | null }>;
  prices: PlanPrice[];
};
type Subscription = {
  plan_id: string;
  plan_name: string;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
} | null;
type Invoice = {
  id: string;
  number: string | null;
  status: string | null;
  currency: string;
  amount_due: number;
  amount_paid: number;
  created: number;
  due_date: number | null;
  period_start: number;
  period_end: number;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  description: string | null;
};
type BillingData = {
  organization: { name: string };
  subscription: Subscription;
  plans: Plan[];
  invoices: Invoice[];
  hasMoreInvoices: boolean;
  nextInvoiceCursor: string | null;
  billingError: string | null;
};
type BillingResponse = {
  message?: string;
  error?: string;
  url?: string;
  cancelAtPeriodEnd?: boolean;
} & Partial<BillingData>;

const featureNames: Record<string, string> = {
  stores: "Stores",
  members: "Team members",
  products: "Products",
  locations: "Locations",
  barcode_scanning: "Barcode scanning",
  public_store: "Public storefront",
};

function formatPrice(amount: number | string, currency: string, interval: string) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) return "Price configured by provider";
  const formatted = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(numericAmount);
  return `${formatted} / ${interval === "year" ? "year" : "month"}`;
}

function formatDate(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "Not scheduled";
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function formatInvoiceAmount(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

function humanize(value: string | null) {
  if (!value) return "Unknown";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function SaasBilling({
  checkoutStatus,
}: {
  checkoutStatus?: "success" | "cancelled";
}) {
  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [visibleCheckoutStatus, setVisibleCheckoutStatus] = useState<
    "success" | "cancelled" | null
  >(null);

  const loadBilling = useCallback(async (cursor?: string, append = false) => {
    if (!append) setLoading(true);
    setError("");
    try {
      const query = cursor ? `?starting_after=${encodeURIComponent(cursor)}` : "";
      const response = await fetch(`/api/saas/billing${query}`, { cache: "no-store" });
      const result = await response.json() as BillingResponse;
      if (!response.ok) throw new Error(result.error || "Could not load billing.");
      if (!result.organization || !result.plans || !result.invoices) {
        throw new Error("The billing service returned incomplete data.");
      }
      setData((current) => append && current
        ? { ...result as BillingData, invoices: [...current.invoices, ...result.invoices!] }
        : result as BillingData);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load billing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  useEffect(() => {
    setVisibleCheckoutStatus(checkoutStatus ?? null);
  }, [checkoutStatus]);

  async function submit(action: string, payload: Record<string, string> = {}) {
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/billing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const result = await response.json() as BillingResponse;
      if (!response.ok) throw new Error(result.error || "Could not update billing.");
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      setNotice(result.message || "Billing settings updated.");
      await loadBilling();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update billing.");
    } finally {
      setBusy("");
    }
  }

  const subscription = data?.subscription ?? null;
  const stripeManaged = Boolean(subscription?.stripe_subscription_id);
  const hasActiveStripeSubscription = Boolean(
    stripeManaged && subscription &&
    ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(subscription.status)
  );
  const endDate = formatDate(subscription?.current_period_end);
  const invoices = data?.invoices ?? [];

  return (
    <div className="saas-billing-page">
      <header className="saas-header">
        <div>
          <span className="muted">ACCOUNT</span>
          <h1>Plans &amp; billing</h1>
          <p>Manage your subscription, payment method, and invoices for {data?.organization.name ?? "your business"}.</p>
        </div>
        <button className="button secondary" type="button" disabled={loading} onClick={() => void loadBilling()}>
          Refresh
        </button>
      </header>

      {error && <div className="saas-billing-alert error" role="alert">{error}</div>}
      {notice && <div className="saas-billing-alert success" role="status">{notice}</div>}
      {visibleCheckoutStatus === "success" && (
        <div className="saas-billing-alert success" role="status">
          Checkout completed. Your subscription details may take a moment to update; use Refresh if needed.
        </div>
      )}
      {visibleCheckoutStatus === "cancelled" && (
        <div className="saas-billing-alert" role="status">
          Checkout was canceled. No payment was completed.
        </div>
      )}
      {data?.billingError && <div className="saas-billing-alert error" role="status">{data.billingError}</div>}
      {loading && !data && <PageContentSkeleton />}

      {data && (
        <>
          <section className="saas-card saas-billing-current">
            <div className="saas-billing-current-heading">
              <div>
                <span className="muted">CURRENT PLAN</span>
                <h2>{subscription?.plan_name ?? "No active plan"}</h2>
                <p>{subscription ? "Your plan and included features are shown below." : "Choose a plan to activate billing for your business."}</p>
              </div>
              <span className={`saas-billing-status ${subscription?.status ?? "none"}`}>
                {humanize(subscription?.status ?? "not configured")}
              </span>
            </div>
            <dl className="saas-billing-facts">
              <div><dt>Billing period started</dt><dd>{formatDate(subscription?.current_period_start)}</dd></div>
              <div><dt>Next renewal / end date</dt><dd>{endDate}</dd></div>
              <div><dt>Cancellation</dt><dd>{subscription?.cancel_at_period_end ? `Scheduled for ${endDate}` : "Not scheduled"}</dd></div>
            </dl>
            {subscription?.cancel_at_period_end && (
              <p className="saas-billing-cancel-note">Your paid features remain available until {endDate}.</p>
            )}
            {subscription?.status === "past_due" && (
              <p className="saas-billing-cancel-note warning">Payment needs attention. Update your payment method in the billing portal.</p>
            )}
            <div className="saas-billing-actions">
              {stripeManaged && (
                <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => void submit("portal")}>
                  {busy === "portal" ? "Opening…" : "Manage payment method"}
                </button>
              )}
              {stripeManaged && !subscription?.cancel_at_period_end && subscription?.status !== "canceled" && (
                <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => {
                  if (window.confirm(`Cancel this subscription at the end of ${endDate}? Your plan stays active until then.`)) {
                    void submit("cancel");
                  }
                }}>
                  {busy === "cancel" ? "Updating…" : "Cancel at period end"}
                </button>
              )}
              {stripeManaged && subscription?.cancel_at_period_end && subscription.status !== "canceled" && (
                <button className="button primary" type="button" disabled={Boolean(busy)} onClick={() => void submit("resume")}>
                  {busy === "resume" ? "Updating…" : "Keep my subscription"}
                </button>
              )}
            </div>
          </section>

          <section className="saas-billing-plans-section">
            <div className="saas-billing-section-heading">
              <div><span className="muted">PLANS</span><h2>Choose the right plan</h2></div>
              <p>Payments are processed securely by Stripe. Card details are never stored in this app.</p>
            </div>
            <div className="saas-billing-plan-grid">
              {data.plans.map((plan) => {
                const isCurrent = subscription?.plan_id === plan.id;
                const monthly = formatPrice(plan.monthly_price, plan.currency, "month");
                const yearly = plan.yearly_price === null
                  ? null
                  : formatPrice(plan.yearly_price, plan.currency, "year");
                return (
                  <article className={`saas-card saas-billing-plan${plan.featured ? " featured" : ""}`} key={plan.id}>
                    <div className="saas-billing-plan-title">
                      <div><h3>{plan.name}</h3>{plan.featured && <span>Popular</span>}</div>
                      {isCurrent && <small>Current</small>}
                    </div>
                    <p>{plan.description}</p>
                    <div className="saas-billing-prices">
                      <span>{monthly}</span>
                      {yearly && <span>{yearly}</span>}
                    </div>
                    <ul>
                      {plan.features.filter((feature) => feature.enabled).map((feature) => (
                        <li key={feature.key}>
                          <span>{featureNames[feature.key] ?? humanize(feature.key)}</span>
                          <strong>{feature.limit === null ? "Included" : `${feature.limit.toLocaleString()} limit`}</strong>
                        </li>
                      ))}
                    </ul>
                    {hasActiveStripeSubscription ? (
                      <button className={isCurrent ? "button secondary" : "button primary"} type="button" disabled={Boolean(busy)} onClick={() => void submit("portal")}>
                        {isCurrent ? "Manage plan" : "Change plan"}
                      </button>
                    ) : (
                      <div className="saas-billing-checkout-options">
                        {plan.prices.map((price) => {
                          const priceLabel = price.currency === plan.currency
                            ? (price.interval === "year" ? yearly : monthly)
                            : null;
                          return (
                            <button
                              className={isCurrent ? "button secondary" : "button primary"}
                              type="button"
                              key={price.stripePriceId}
                              disabled={Boolean(busy)}
                              onClick={() => void submit("checkout", { priceId: price.stripePriceId })}
                            >
                              {busy === "checkout" ? "Opening checkout…" : `Choose ${price.interval === "year" ? "annual" : "monthly"}${priceLabel ? ` · ${priceLabel}` : price.currency !== plan.currency ? ` · ${price.currency} in Stripe` : ""}`}
                            </button>
                          );
                        })}
                        {!plan.prices.length && <small>Online checkout is not configured for this plan yet.</small>}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="saas-card saas-billing-invoices">
            <div className="saas-billing-section-heading">
              <div><span className="muted">PAYMENTS</span><h2>Invoices &amp; payment history</h2></div>
              {stripeManaged && <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => void submit("portal")}>View all in Stripe</button>}
            </div>
            {!subscription?.stripe_customer_id ? (
              <p className="saas-billing-empty">Invoices will appear here after your first Stripe checkout.</p>
            ) : invoices.length === 0 ? (
              <p className="saas-billing-empty">No invoices have been issued for this account yet.</p>
            ) : (
              <>
                <div className="saas-table-wrap"><table className="saas-table">
                  <thead><tr><th>Invoice</th><th>Billing period</th><th>Amount paid</th><th>Status</th><th>Documents</th></tr></thead>
                  <tbody>{invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td>{invoice.number || invoice.id}<small>{formatDate(invoice.created)}</small></td>
                      <td>{formatDate(invoice.period_start)} – {formatDate(invoice.period_end)}</td>
                      <td>{formatInvoiceAmount(invoice.amount_paid || invoice.amount_due, invoice.currency)}</td>
                      <td><span className={`saas-billing-status ${invoice.status ?? "unknown"}`}>{humanize(invoice.status)}</span></td>
                      <td>
                        {invoice.hosted_invoice_url && <a href={invoice.hosted_invoice_url} target="_blank" rel="noreferrer">View</a>}
                        {invoice.invoice_pdf && <> · <a href={invoice.invoice_pdf} target="_blank" rel="noreferrer">PDF</a></>}
                        {!invoice.hosted_invoice_url && !invoice.invoice_pdf && "—"}
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
                {data.hasMoreInvoices && data.nextInvoiceCursor && (
                  <button className="button secondary saas-billing-load-more" type="button" disabled={loading} onClick={() => void loadBilling(data.nextInvoiceCursor!, true)}>
                    {loading ? "Loading…" : "Load older invoices"}
                  </button>
                )}
              </>
            )}
          </section>
          <p className="saas-billing-footnote">Plan changes and payment details are handled by Stripe. Invoice records shown here are retrieved directly from Stripe and are not editable in this workspace.</p>
        </>
      )}
    </div>
  );
}
