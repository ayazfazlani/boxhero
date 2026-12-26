"use client";

import Link from "next/link";
import type { SaasUser } from "@/lib/saas-auth";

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

export function SaasDashboard({ user }: { user: SaasUser }) {
  const modules = categoryModules[user.organization.business_category] ?? categoryModules.other;
  const trialEnd = user.organization.trial_ends_at
    ? new Date(user.organization.trial_ends_at).toLocaleDateString()
    : null;

  return (
    <div className="saas-shell">
      <header className="saas-header">
        <div>
          <span className="muted">BUSINESS WORKSPACE</span>
          <h1>{user.organization.name}</h1>
          <p>{categoryLabels[user.organization.business_category] ?? "Business"} · {user.organization.default_currency}</p>
        </div>
      </header>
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
