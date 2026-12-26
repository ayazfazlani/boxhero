"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { SaasBlogAdmin } from "@/components/SaasBlogAdmin";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";

type PlanFeature = { key: string; enabled: boolean; limit: number | string | null };
type BillingPrice = { id?: number; stripePriceId: string; currency: string; interval: "month" | "year"; active: boolean };
type Plan = {
  id: number | string;
  key: string;
  name: string;
  description: string;
  monthly_price: number | string;
  yearly_price: number | string | null;
  currency: string;
  featured: boolean;
  active: boolean;
  sort_order: number;
  features: PlanFeature[];
  prices: BillingPrice[];
};
type Tenant = {
  id: number | string;
  name: string;
  slug: string;
  business_category: string;
  default_currency: string;
  timezone: string;
  organization_status: string;
  created_at: string;
  owner_user_id: number | string;
  owner_name: string;
  owner_email: string;
  subscription_id: number | string | null;
  subscription_status: string | null;
  plan_id: number | string | null;
  plan_key: string | null;
  plan_name: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  member_count: number | string;
  store_count: number | string;
  product_count: number | string;
  movement_count: number | string;
  role_count?: number | string;
  owner_permissions?: string[];
};
type PermissionItem = { key: string; description: string };
type PlatformUser = {
  id: number | string;
  name: string;
  email: string;
  email_verified_at: string | null;
  is_platform_admin: boolean;
  is_environment_admin: boolean;
  created_at: string;
  active_membership_count: number | string;
  organizations: Array<{
    organizationId: number | string;
    organizationName: string;
    organizationSlug: string;
    membershipStatus: string;
    isOwner: boolean;
  }>;
};
type PlatformStorefront = {
  id: number | string;
  slug: string;
  published: boolean;
  public_enabled: boolean;
  updated_at: string;
  name: string;
  organization_id: number | string;
  organization_name: string;
  organization_status: string;
  owner_email: string;
  product_count: number | string;
};
type PlatformInvoice = {
  id: number | string;
  stripe_invoice_id: string;
  organization_id: number | string;
  organization_name: string;
  owner_email: string;
  invoice_number: string | null;
  status: string;
  currency: string;
  amount_due: number | string;
  amount_paid: number | string;
  amount_remaining: number | string;
  attempt_count: number | string;
  last_payment_failed_at: string | null;
  created_at_stripe: string;
  due_date: string | null;
  paid_at: string | null;
};
type BillingRevenue = {
  currency: string;
  amount_paid_minor: string;
  paid_invoice_count: string;
};
type AdminData = {
  metrics: Record<string, string | number>;
  tenants: Tenant[];
  plans: Plan[];
  permissions?: PermissionItem[];
  users: PlatformUser[];
  activity: Array<Record<string, unknown>>;
  webhookEvents: Array<Record<string, unknown>>;
  publicStores: PlatformStorefront[];
  billingRevenue: BillingRevenue[];
};

type AdminPanel = "overview" | "tenants" | "billing" | "subscriptions" | "plans" | "users" | "blogs" | "activity" | "public-stores";

const adminNavigation: Array<{ id: AdminPanel; title: string; icon: string; group: string }> = [
  { id: "overview", title: "Overview", icon: "⌂", group: "Platform" },
  { id: "tenants", title: "Tenants", icon: "▣", group: "Platform" },
  { id: "public-stores", title: "Public stores", icon: "⌖", group: "Platform" },
  { id: "billing", title: "Billing overview", icon: "＄", group: "Commerce" },
  { id: "subscriptions", title: "Subscriptions & billing", icon: "＄", group: "Commerce" },
  { id: "plans", title: "Plans & pricing", icon: "◇", group: "Commerce" },
  { id: "blogs", title: "Blogs", icon: "✎", group: "Content" },
  { id: "users", title: "Users", icon: "♙", group: "Manage" },
  { id: "activity", title: "Activity & audit", icon: "◷", group: "Manage" },
];

const featureLabels: Record<string, string> = {
  stores: "Stores",
  members: "Team members",
  products: "Products",
  locations: "Locations",
  barcode_scanning: "Barcode scanning",
  public_store: "Public storefront",
};
const subscriptionStatuses = [
  "trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused",
];
const emptyPlan = (): Omit<Plan, "id"> => ({
  key: "",
  name: "",
  description: "",
  monthly_price: 0,
  yearly_price: null,
  currency: "USD",
  featured: false,
  active: true,
  sort_order: 10,
  features: Object.keys(featureLabels).map((key) => ({
    key,
    enabled: !["barcode_scanning", "public_store"].includes(key),
    limit: null,
  })),
  prices: [],
});

function dateTimeLocal(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function displayDate(value: unknown) {
  if (typeof value !== "string") return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function displayNumber(value: unknown) {
  return new Intl.NumberFormat().format(Number(value ?? 0));
}

function displayStripeAmount(value: unknown, currency: string) {
  const text = String(value ?? "");
  if (!/^\d+$/.test(text)) return "—";
  const minor = BigInt(text);
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10n ** BigInt(digits);
  const whole = minor / scale;
  const fraction = (minor % scale).toString().padStart(digits, "0");
  const groupedWhole = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 0,
  }).format(whole);
  return formatter.formatToParts(0).map((part) => {
    if (part.type === "integer") return groupedWhole;
    if (part.type === "group") return "";
    if (part.type === "fraction") return fraction;
    return part.value;
  }).join("");
}

export function SaasSuperAdmin({ user }: { user: SaasUser }) {
  const router = useRouter();
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tenantSearch, setTenantSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [publicStoreSearch, setPublicStoreSearch] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [tenantStatus, setTenantStatus] = useState("active");
  const [tenantPermissions, setTenantPermissions] = useState<string[]>([]);
  const [subscriptionForm, setSubscriptionForm] = useState({
    planId: "",
    status: "trialing",
    currentPeriodEnd: "",
    cancelAtPeriodEnd: false,
  });
  const [planForm, setPlanForm] = useState(emptyPlan());
  const [editingPlanId, setEditingPlanId] = useState("");
  const [activePanel, setActivePanel] = useState<AdminPanel>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [billingInvoices, setBillingInvoices] = useState<PlatformInvoice[]>([]);
  const [billingInvoicesLoading, setBillingInvoicesLoading] = useState(false);
  const [billingInvoiceError, setBillingInvoiceError] = useState("");
  const [billingInvoiceHasMore, setBillingInvoiceHasMore] = useState(false);
  const [billingInvoicePage, setBillingInvoicePage] = useState(1);
  const [billingInvoiceSearch, setBillingInvoiceSearch] = useState("");
  const [billingInvoiceReload, setBillingInvoiceReload] = useState(0);
  const [invoiceSyncCursor, setInvoiceSyncCursor] = useState<string | null>(null);
  const [invoiceSyncComplete, setInvoiceSyncComplete] = useState(false);
  const [invoiceSyncing, setInvoiceSyncing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/saas/super-admin", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load platform administration.");
      const next = result as AdminData;
      setData(next);
      setSelectedTenantId((current) =>
        current && next.tenants.some((tenant) => String(tenant.id) === current)
          ? current
          : String(next.tenants[0]?.id ?? "")
      );
      setSelectedPlanId((current) =>
        current && next.plans.some((plan) => String(plan.id) === current)
          ? current
          : String(next.plans[0]?.id ?? "")
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load platform administration.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (activePanel !== "billing" || !data) return;
    const controller = new AbortController();
    setBillingInvoicesLoading(true);
    setBillingInvoiceError("");
    const params = new URLSearchParams({
      page: String(billingInvoicePage),
      search: billingInvoiceSearch,
    });
    void fetch(`/api/saas/super-admin/invoices?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load tenant invoices.");
        return result as {
          invoices: PlatformInvoice[];
          hasMore: boolean;
          syncCursor: string | null;
          syncComplete: boolean;
        };
      })
      .then((result) => {
        setBillingInvoices(result.invoices);
        setBillingInvoiceHasMore(result.hasMore);
        setInvoiceSyncCursor(result.syncCursor);
        setInvoiceSyncComplete(result.syncComplete);
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setBillingInvoiceError(
          requestError instanceof Error ? requestError.message : "Could not load tenant invoices."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBillingInvoicesLoading(false);
      });
    return () => controller.abort();
  }, [activePanel, billingInvoicePage, billingInvoiceReload, billingInvoiceSearch, data]);

  const tenants = data?.tenants ?? [];
  const plans = data?.plans ?? [];
  const allPermissions = data?.permissions ?? [];
  const missingAccessCount = useMemo(
    () => tenants.filter((tenant) => (tenant.owner_permissions?.length ?? 0) === 0).length,
    [tenants]
  );
  const selectedPlan = plans.find((plan) => String(plan.id) === selectedPlanId) ?? null;
  const filteredTenants = useMemo(() => {
    const search = tenantSearch.trim().toLocaleLowerCase();
    if (!search) return tenants;
    return tenants.filter((tenant) => [
      tenant.name, tenant.slug, tenant.owner_name, tenant.owner_email,
      tenant.plan_name ?? "", tenant.subscription_status ?? "", tenant.organization_status,
    ].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [tenantSearch, tenants]);
  const filteredUsers = useMemo(() => {
    const search = userSearch.trim().toLocaleLowerCase();
    const users = data?.users ?? [];
    if (!search) return users;
    return users.filter((platformUser) => [
      platformUser.name,
      platformUser.email,
      ...platformUser.organizations.flatMap((organization) => [
        organization.organizationName,
        organization.organizationSlug,
        organization.membershipStatus,
      ]),
    ].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [data?.users, userSearch]);
  const filteredPublicStores = useMemo(() => {
    const search = publicStoreSearch.trim().toLocaleLowerCase();
    const stores = data?.publicStores ?? [];
    if (!search) return stores;
    return stores.filter((store) => [
      store.name,
      store.slug,
      store.organization_name,
      store.owner_email,
    ].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [data?.publicStores, publicStoreSearch]);
  const visibleTenants = activePanel === "subscriptions"
    ? filteredTenants.filter((tenant) => tenant.subscription_id)
    : filteredTenants;
  const selectedTenant = activePanel === "subscriptions"
    ? visibleTenants.find((tenant) => String(tenant.id) === selectedTenantId) ?? visibleTenants[0] ?? null
    : tenants.find((tenant) => String(tenant.id) === selectedTenantId) ?? null;

  useEffect(() => {
    if (activePanel !== "subscriptions" || !visibleTenants.length ||
        visibleTenants.some((tenant) => String(tenant.id) === selectedTenantId)) return;
    setSelectedTenantId(String(visibleTenants[0].id));
  }, [activePanel, selectedTenantId, visibleTenants]);

  useEffect(() => {
    if (!selectedTenant) return;
    setTenantStatus(selectedTenant.organization_status);
    setTenantPermissions(selectedTenant.owner_permissions ?? []);
    setSubscriptionForm({
      planId: String(selectedTenant.plan_id ?? plans.find((plan) => plan.active)?.id ?? ""),
      status: selectedTenant.subscription_status ?? "incomplete",
      currentPeriodEnd: dateTimeLocal(selectedTenant.current_period_end),
      cancelAtPeriodEnd: selectedTenant.cancel_at_period_end,
    });
  }, [selectedTenant, plans]);

  useEffect(() => {
    if (editingPlanId || !selectedPlan) return;
    setPlanForm({
      ...selectedPlan,
      sort_order: Number(selectedPlan.sort_order),
      features: Object.keys(featureLabels).map((key) => {
        const feature = selectedPlan.features.find((item) => item.key === key);
        return feature ?? { key, enabled: false, limit: null };
      }),
      prices: selectedPlan.prices.map((price) => ({ ...price })),
    });
  }, [editingPlanId, selectedPlan]);

  async function runQuickAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/super-admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save this platform change.");
      setNotice(result.message || "Platform settings saved.");
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save this platform change.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAction(event: FormEvent<HTMLFormElement>, payload: Record<string, unknown>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/super-admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save this platform change.");
      setNotice(result.message || "Platform settings saved.");
      if (payload.action === "plan.save" && result.planId) {
        setEditingPlanId("");
        setSelectedPlanId(String(result.planId));
      }
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save this platform change.");
    } finally {
      setBusy(false);
    }
  }

  async function syncStripeInvoices() {
    setInvoiceSyncing(true);
    setBillingInvoiceError("");
    setError("");
    setNotice("");
    let cursor = invoiceSyncCursor;
    let hasMore = true;
    let pages = 0;
    let synced = 0;
    let unrelated = 0;
    try {
      while (hasMore && pages < 10) {
        const response = await fetch("/api/saas/super-admin/invoices", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(cursor ? { startingAfter: cursor } : {}),
        });
        const result = await response.json() as {
          error?: string;
          synced?: number;
          unrelated?: number;
          hasMore?: boolean;
          nextCursor?: string | null;
        };
        if (!response.ok) throw new Error(result.error || "Could not import Stripe invoices.");
        if (typeof result.hasMore !== "boolean" ||
            (result.hasMore && typeof result.nextCursor !== "string")) {
          throw new Error("Stripe returned an incomplete invoice import page.");
        }
        synced += Number(result.synced ?? 0);
        unrelated += Number(result.unrelated ?? 0);
        hasMore = result.hasMore;
        cursor = result.nextCursor ?? null;
        setInvoiceSyncCursor(cursor);
        setInvoiceSyncComplete(!hasMore);
        pages += 1;
      }
      setNotice(hasMore
        ? `Imported ${synced} tenant invoices in this batch. Continue to import the next Stripe pages.`
        : `Stripe invoice import complete. Synced ${synced} tenant invoices; skipped ${unrelated} unrelated invoices.`);
      await loadData();
      setBillingInvoiceReload((current) => current + 1);
    } catch (requestError) {
      setBillingInvoiceError(
        requestError instanceof Error ? requestError.message : "Could not import Stripe invoices."
      );
    } finally {
      setInvoiceSyncing(false);
    }
  }

  function editPlan(plan: Plan) {
    setEditingPlanId(String(plan.id));
    setSelectedPlanId(String(plan.id));
    setPlanForm({
      ...plan,
      sort_order: Number(plan.sort_order),
      monthly_price: Number(plan.monthly_price),
      yearly_price: plan.yearly_price === null ? null : Number(plan.yearly_price),
      features: Object.keys(featureLabels).map((key) =>
        plan.features.find((feature) => feature.key === key) ?? { key, enabled: false, limit: null }
      ),
      prices: plan.prices.map((price) => ({ ...price })),
    });
  }

  function startNewPlan() {
    setSelectedPlanId("");
    setEditingPlanId("new");
    setPlanForm(emptyPlan());
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }

  const activeNavigation = adminNavigation.find((item) => item.id === activePanel);

  const metrics = [
    ["Tenants", data?.metrics.organizations],
    ["Active tenants", data?.metrics.active_organizations],
    ["Accounts", data?.metrics.users],
    ["Stores", data?.metrics.stores],
    ["Active Stripe subscriptions", data?.metrics.active_stripe_subscriptions],
    ["Trialing subscriptions", data?.metrics.trialing_subscriptions],
    ["Tenants with paid invoices", data?.metrics.paid_invoice_tenants],
    ["Payment attention", data?.metrics.payment_attention],
    ["Canceled subscriptions", data?.metrics.canceled_subscriptions],
    ["Pending webhooks", data?.metrics.pending_webhooks],
  ];

  return (
    <main className={`platform-admin-app${sidebarOpen ? " sidebar-open" : ""}`}>
      <header className="platform-admin-topbar">
        <button
          type="button"
          className="platform-admin-menu-button"
          aria-label="Toggle platform navigation"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((open) => !open)}
        >
          ☰
        </button>
        <div className="platform-admin-topbar-title">
          <strong>{activeNavigation?.title ?? "Overview"}</strong>
          <span>Platform administration</span>
        </div>
        <div>
          <span className="platform-admin-identity">{user.name} · {user.email}</span>
          <Link className="button" href="/app">Tenant workspace</Link>
        </div>
      </header>
      <button type="button" className="platform-admin-sidebar-backdrop" aria-label="Close platform navigation" onClick={() => setSidebarOpen(false)} />
      <div className="platform-admin-body">
        <aside className="platform-admin-sidebar">
          <Link href="/platform-admin" className="platform-admin-brand">
            <span aria-hidden="true">◆</span>
            <span><strong>POS FOR SHOPS</strong><small>PLATFORM ADMIN</small></span>
          </Link>
          {(["Platform", "Commerce", "Content", "Manage"] as const).map((group) => (
            <div className="platform-admin-nav-group" key={group}>
              <span>{group}</span>
              <nav aria-label={`${group} administration`}>
                {adminNavigation.filter((item) => item.group === group).map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={activePanel === item.id ? "active" : ""}
                    aria-current={activePanel === item.id ? "page" : undefined}
                    onClick={() => {
                      setActivePanel(item.id);
                      setSidebarOpen(false);
                    }}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                    {item.title}
                    {item.id === "subscriptions" && Number(data?.metrics.payment_attention ?? 0) > 0 && (
                      <b>{displayNumber(data?.metrics.payment_attention)}</b>
                    )}
                  </button>
                ))}
              </nav>
            </div>
          ))}
          <div className="platform-admin-sidebar-footer">
            <span className="platform-admin-admin-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{user.name}</strong><small>Super Admin</small></span>
            <button type="button" className="platform-admin-signout" disabled={busy} onClick={() => void signOut()}>Sign out</button>
          </div>
        </aside>
        <div className="platform-admin-content saas-super-admin">
        <header className="platform-admin-heading">
          <div>
            <span className="muted">PLATFORM ADMINISTRATION</span>
            <h1>{activeNavigation?.title ?? "Overview"}</h1>
            <p>{activePanel === "overview"
              ? "Platform health, tenant growth, billing attention, and recent activity."
              : activePanel === "tenants"
                ? "Review tenant profiles, usage, owners, and access status."
                : activePanel === "subscriptions"
                  ? "Monitor billing state, subscription periods, and payment follow-up."
                  : activePanel === "billing"
                    ? "Track paid tenants, Stripe invoice history, and payment failures."
                  : activePanel === "plans"
                    ? "Manage platform plans, entitlements, and Stripe price mappings."
                    : activePanel === "blogs"
                      ? "Create and publish blog posts with Cloudinary images for SEO and marketing."
                      : activePanel === "public-stores"
                        ? "Review public storefronts and hide fake or unverified listings without deleting their inventory."
                      : activePanel === "users"
                        ? "Search platform accounts and manage tenant membership access."
                        : "Review platform administrator actions and billing events."}</p>
          </div>
          <button type="button" className="button" onClick={() => void loadData()}>Refresh</button>
        </header>
      {notice && <div className="notice success" role="status">{notice}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {activePanel === "blogs" ? (
        <SaasBlogAdmin />
      ) : loading ? <PageContentSkeleton /> : data && (
        <>
          {activePanel === "overview" && (
            <section className="platform-admin-overview">
              <div className="saas-admin-metrics">
                {metrics.map(([label, value]) => (
                  <article className="saas-card" key={label}>
                    <span className="muted">{label}</span>
                    <strong>{displayNumber(value)}</strong>
                  </article>
                ))}
              </div>
              <div className="platform-admin-overview-grid">
                <section className="saas-card">
                  <div className="saas-section-heading">
                    <div><span className="muted">BILLING HEALTH</span><h2>Needs attention</h2></div>
                    <button type="button" className="text-button" onClick={() => setActivePanel("subscriptions")}>View billing</button>
                  </div>
                  <div className="saas-table-wrap"><table className="saas-table">
                    <thead><tr><th>Tenant</th><th>Plan</th><th>Subscription</th><th>Owner</th></tr></thead>
                    <tbody>{tenants.filter((tenant) => ["past_due", "unpaid", "incomplete", "incomplete_expired"].includes(tenant.subscription_status ?? "")).slice(0, 8).map((tenant) => (
                      <tr key={tenant.id}>
                        <td>{tenant.name}</td><td>{tenant.plan_name ?? "—"}</td>
                        <td><span className={`saas-admin-status ${tenant.subscription_status}`}>{tenant.subscription_status?.replaceAll("_", " ")}</span></td>
                        <td>{tenant.owner_email}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                  {!tenants.some((tenant) => ["past_due", "unpaid", "incomplete", "incomplete_expired"].includes(tenant.subscription_status ?? "")) && (
                    <div className="saas-empty-state"><strong>No subscriptions currently need attention</strong></div>
                  )}
                </section>
                <section className="saas-card">
                  <div className="saas-section-heading">
                    <div><span className="muted">TENANT GROWTH</span><h2>Recently created tenants</h2></div>
                    <button type="button" className="text-button" onClick={() => setActivePanel("tenants")}>View all</button>
                  </div>
                  <div className="platform-admin-recent-list">
                    {tenants.slice(0, 6).map((tenant) => (
                      <button type="button" key={tenant.id} onClick={() => {
                        setSelectedTenantId(String(tenant.id));
                        setActivePanel("tenants");
                      }}>
                        <span className="saas-catalog-product-mark">{tenant.name.slice(0, 1).toUpperCase()}</span>
                        <span><strong>{tenant.name}</strong><small>{tenant.owner_email} · {displayDate(tenant.created_at)}</small></span>
                        <b>{tenant.plan_name ?? "No plan"}</b>
                      </button>
                    ))}
                    {!tenants.length && <div className="saas-empty-state"><strong>No tenants registered</strong></div>}
                  </div>
                </section>
                <section className="saas-card">
                  <div className="saas-section-heading">
                    <div><span className="muted">PLATFORM ACTIVITY</span><h2>Latest admin actions</h2></div>
                    <button type="button" className="text-button" onClick={() => setActivePanel("activity")}>Audit log</button>
                  </div>
                  <div className="platform-admin-recent-list">
                    {data.activity.slice(0, 6).map((event) => (
                      <div className="platform-admin-activity-row" key={String(event.id)}>
                        <span className="platform-admin-activity-dot" />
                        <span><strong>{String(event.action)}</strong><small>{String(event.actor_name ?? "System")} · {displayDate(event.created_at)}</small></span>
                      </div>
                    ))}
                    {!data.activity.length && <div className="saas-empty-state"><strong>No admin activity yet</strong></div>}
                  </div>
                </section>
                <section className="saas-card">
                  <div className="saas-section-heading">
                    <div><span className="muted">ACCOUNTS</span><h2>User activity</h2></div>
                    <button type="button" className="text-button" onClick={() => setActivePanel("users")}>Manage users</button>
                  </div>
                  <div className="platform-admin-user-stats">
                    <span><strong>{displayNumber(data.metrics.users)}</strong><small>Total accounts</small></span>
                    <span><strong>{displayNumber(data.users.filter((platformUser) => platformUser.email_verified_at).length)}</strong><small>Verified emails</small></span>
                    <span><strong>{displayNumber(data.users.filter((platformUser) => !platformUser.email_verified_at).length)}</strong><small>Awaiting verification</small></span>
                  </div>
                </section>
              </div>
              <p className="saas-admin-warning">Stripe invoice history is synced from signed webhooks and can be backfilled from Stripe. This console does not charge cards or issue refunds.</p>
            </section>
          )}

          {activePanel === "billing" && (
            <section className="platform-admin-overview">
              <div className="saas-admin-metrics">
                {[
                  ["Tenants with paid invoices", data.metrics.paid_invoice_tenants],
                  ["Active Stripe subscriptions", data.metrics.active_stripe_subscriptions],
                  ["Trialing subscriptions", data.metrics.trialing_subscriptions],
                  ["Paid invoices", data.metrics.paid_invoice_count],
                  ["Open invoices", data.metrics.open_invoice_count],
                  ["Failed invoices", data.metrics.failed_invoice_count],
                ].map(([label, value]) => (
                  <article className="saas-card" key={label}>
                    <span className="muted">{label}</span>
                    <strong>{displayNumber(value)}</strong>
                  </article>
                ))}
              </div>

              <section className="saas-card">
                <div className="saas-section-heading">
                  <div><span className="muted">COLLECTED PAYMENTS</span><h2>Paid invoice totals</h2></div>
                  <small>All time · totals stay separated by currency</small>
                </div>
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead><tr><th>Currency</th><th>Paid invoices</th><th>Total collected</th></tr></thead>
                    <tbody>
                      {data.billingRevenue.map((revenue) => (
                        <tr key={revenue.currency}>
                          <td>{revenue.currency.toUpperCase()}</td>
                          <td>{displayNumber(revenue.paid_invoice_count)}</td>
                          <td>{displayStripeAmount(revenue.amount_paid_minor, revenue.currency)}</td>
                        </tr>
                      ))}
                      {!data.billingRevenue.length && (
                        <tr><td colSpan={3}>No paid invoices have been recorded yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="saas-card">
                <div className="saas-section-heading">
                  <div><span className="muted">TENANT BILLING</span><h2>Invoice history</h2></div>
                  <button
                    type="button"
                    className="button primary"
                    disabled={invoiceSyncing || busy}
                    onClick={() => void syncStripeInvoices()}
                  >
                    {invoiceSyncing
                      ? "Importing invoices…"
                      : invoiceSyncCursor
                        ? "Continue Stripe import"
                        : invoiceSyncComplete
                          ? "Re-import Stripe invoices"
                          : "Import existing Stripe invoices"}
                  </button>
                </div>
                <p>New invoices arrive through Stripe webhooks. Import is safe to repeat and processes up to 1,000 invoices per batch.</p>
                <label className="search-field saas-admin-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    aria-label="Search tenant invoices"
                    placeholder="Search tenant, owner, or invoice…"
                    value={billingInvoiceSearch}
                    onChange={(event) => {
                      setBillingInvoiceSearch(event.target.value);
                      setBillingInvoicePage(1);
                    }}
                  />
                </label>
                {billingInvoiceError && <div className="notice error" role="alert">{billingInvoiceError}</div>}
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>Tenant / owner</th><th>Invoice</th><th>Created</th><th>Due</th>
                        <th>Amount due</th><th>Paid</th><th>Remaining</th><th>Status</th><th>Attempts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {billingInvoices.map((invoice) => (
                        <tr key={invoice.stripe_invoice_id}>
                          <td>{invoice.organization_name}<br /><small>{invoice.owner_email}</small></td>
                          <td>{invoice.invoice_number ?? invoice.stripe_invoice_id}<br /><small>{invoice.stripe_invoice_id}</small></td>
                          <td>{displayDate(invoice.created_at_stripe)}</td>
                          <td>{displayDate(invoice.due_date)}</td>
                          <td>{displayStripeAmount(invoice.amount_due, invoice.currency)}</td>
                          <td>{displayStripeAmount(invoice.amount_paid, invoice.currency)}</td>
                          <td>{displayStripeAmount(invoice.amount_remaining, invoice.currency)}</td>
                          <td>
                            <span className={`saas-admin-status ${invoice.status === "paid" ? "active" : invoice.status === "open" ? "past_due" : "suspended"}`}>
                              {invoice.status === "open" && (Number(invoice.attempt_count) > 0 || invoice.last_payment_failed_at)
                                ? "payment failed"
                                : invoice.status.replaceAll("_", " ")}
                            </span>
                          </td>
                          <td>{displayNumber(invoice.attempt_count)}</td>
                        </tr>
                      ))}
                      {!billingInvoicesLoading && !billingInvoices.length && (
                        <tr><td colSpan={9}>No matching tenant invoices found.</td></tr>
                      )}
                      {billingInvoicesLoading && (
                        <tr><td colSpan={9}>Loading invoices…</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="saas-admin-actions">
                  <button
                    type="button"
                    className="button"
                    disabled={billingInvoicesLoading || billingInvoicePage <= 1}
                    onClick={() => setBillingInvoicePage((page) => Math.max(1, page - 1))}
                  >
                    Previous
                  </button>
                  <span>Page {billingInvoicePage}</span>
                  <button
                    type="button"
                    className="button"
                    disabled={billingInvoicesLoading || !billingInvoiceHasMore}
                    onClick={() => setBillingInvoicePage((page) => page + 1)}
                  >
                    Next
                  </button>
                </div>
              </section>
            </section>
          )}

          {(activePanel === "tenants" || activePanel === "subscriptions") && (
            <section className="saas-super-admin-tenants">
              <div className="saas-card saas-admin-tenant-list">
                <div className="saas-panel-heading">
                  <strong>{activePanel === "subscriptions" ? "Subscriptions" : "Tenants"}</strong>
                  <span>{visibleTenants.length} / {tenants.length}</span>
                </div>
                {activePanel === "tenants" && missingAccessCount > 0 && (
                  <div className="saas-admin-bulk-bar">
                    <span>{missingAccessCount} tenant{missingAccessCount === 1 ? "" : "s"} missing default role permissions</span>
                    <button
                      type="button"
                      className="button primary small"
                      disabled={busy}
                      onClick={() => void runQuickAction({ action: "tenant.assign-access", bulkMissing: true })}
                    >
                      Fix all missing access
                    </button>
                  </div>
                )}
                <label className="search-field saas-admin-search">
                  <span aria-hidden="true">⌕</span>
                  <input type="search" aria-label={activePanel === "subscriptions" ? "Search subscriptions" : "Search tenants"} placeholder="Search tenant, owner, plan…" value={tenantSearch} onChange={(event) => setTenantSearch(event.target.value)} />
                </label>
                <div className="saas-admin-tenant-scroll">
                  {visibleTenants.map((tenant) => (
                    <button
                      type="button"
                      key={tenant.id}
                      className={`saas-admin-tenant-row${String(tenant.id) === selectedTenantId ? " selected" : ""}`}
                      onClick={() => setSelectedTenantId(String(tenant.id))}
                    >
                      <span className="saas-catalog-product-mark">{tenant.name.slice(0, 1).toUpperCase()}</span>
                      <span className="saas-admin-tenant-copy">
                        <strong>{tenant.name}</strong>
                        <small>{tenant.owner_email}</small>
                        <small>{tenant.plan_name ?? "No plan"} · {tenant.subscription_status ?? "No subscription"}{(tenant.owner_permissions?.length ?? 0) === 0 ? " · 0 perms" : ""}</small>
                      </span>
                      <span className={`saas-admin-status ${tenant.organization_status}`}>{tenant.organization_status}</span>
                    </button>
                  ))}
                  {!visibleTenants.length && <div className="saas-empty-state"><strong>{activePanel === "subscriptions" && !filteredTenants.length ? "No matching subscriptions" : activePanel === "subscriptions" ? "No subscriptions configured" : "No matching tenants"}</strong></div>}
                </div>
              </div>
              <div className="saas-admin-tenant-details">
                {selectedTenant ? (
                  <>
                    <section className="saas-card">
                      <div className="saas-section-heading">
                        <div><span className="muted">TENANT #{selectedTenant.id}</span><h2>{selectedTenant.name}</h2><small>{selectedTenant.slug} · {selectedTenant.business_category}</small></div>
                        <span className={`saas-admin-status ${selectedTenant.organization_status}`}>{selectedTenant.organization_status}</span>
                      </div>
                      <div className="saas-tenant-usage">
                        <span>Owner<strong>{selectedTenant.owner_name}</strong><small>{selectedTenant.owner_email}</small></span>
                        <span>Members<strong>{displayNumber(selectedTenant.member_count)}</strong></span>
                        <span>Stores<strong>{displayNumber(selectedTenant.store_count)}</strong></span>
                        <span>Products<strong>{displayNumber(selectedTenant.product_count)}</strong></span>
                        <span>Movements (30d)<strong>{displayNumber(selectedTenant.movement_count)}</strong></span>
                        <span>Roles<strong>{displayNumber(selectedTenant.role_count ?? 0)}</strong></span>
                        <span>Owner permissions<strong>{(selectedTenant.owner_permissions ?? []).length} / {allPermissions.length}</strong></span>
                        <span>Created<strong>{displayDate(selectedTenant.created_at)}</strong></span>
                      </div>
                      {activePanel === "tenants" && <form className="saas-admin-form saas-admin-inline-form" onSubmit={(event) => void submitAction(event, {
                        action: "tenant.update", organizationId: selectedTenant.id, status: tenantStatus,
                      })}>
                        <label>Tenant status<select value={tenantStatus} onChange={(event) => setTenantStatus(event.target.value)}>
                          <option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option>
                        </select></label>
                        <button className="button" disabled={busy || tenantStatus === selectedTenant.organization_status}>Save tenant status</button>
                      </form>}
                    </section>
                    {activePanel === "tenants" && (
                      <section className="saas-card">
                        <div className="saas-section-heading">
                          <div>
                            <span className="muted">ACCESS &amp; DEFAULT ROLE</span>
                            <h2>Owner role &amp; permissions</h2>
                            <small>Assigns the default Owner role, links the owner to all stores, and sets permissions.</small>
                          </div>
                          <div className="saas-admin-actions">
                            <button
                              type="button"
                              className="text-button"
                              disabled={busy}
                              onClick={() => setTenantPermissions(allPermissions.map((permission) => permission.key))}
                            >
                              Select all
                            </button>
                            <button
                              type="button"
                              className="text-button"
                              disabled={busy}
                              onClick={() => setTenantPermissions([])}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <form
                          className="saas-admin-form"
                          onSubmit={(event) => void submitAction(event, {
                            action: "tenant.assign-access",
                            organizationId: selectedTenant.id,
                            permissions: tenantPermissions,
                          })}
                        >
                          <div className="saas-admin-permissions-grid">
                            {allPermissions.map((permission) => {
                              const checked = tenantPermissions.includes(permission.key);
                              return (
                                <label className="saas-admin-permission-item" key={permission.key}>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(event) => {
                                      setTenantPermissions((current) =>
                                        event.target.checked
                                          ? [...new Set([...current, permission.key])]
                                          : current.filter((key) => key !== permission.key)
                                      );
                                    }}
                                  />
                                  <span>
                                    <strong>{permission.key}</strong>
                                    <small>{permission.description}</small>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="saas-admin-actions">
                            <button type="submit" className="button primary" disabled={busy}>
                              {busy ? "Saving…" : "Save Default Role & Permissions"}
                            </button>
                            {(selectedTenant.owner_permissions ?? []).length < allPermissions.length && (
                              <button
                                type="button"
                                className="button"
                                disabled={busy}
                                onClick={() => void runQuickAction({
                                  action: "tenant.assign-access",
                                  organizationId: selectedTenant.id,
                                })}
                              >
                                Assign Default Role &amp; All Permissions
                              </button>
                            )}
                          </div>
                        </form>
                      </section>
                    )}
                    {activePanel === "subscriptions" && <section className="saas-card">
                      <div className="saas-section-heading"><div><span className="muted">SUBSCRIPTION</span><h2>{selectedTenant.plan_name ?? "No plan"} · {selectedTenant.subscription_status ?? "Not configured"}</h2></div></div>
                      <div className="saas-subscription-meta">
                        <span>Stripe customer<strong>{selectedTenant.stripe_customer_id ?? "Not linked"}</strong></span>
                        <span>Stripe subscription<strong>{selectedTenant.stripe_subscription_id ?? "Not linked"}</strong></span>
                        <span>Period end<strong>{displayDate(selectedTenant.current_period_end)}</strong></span>
                      </div>
                      <form className="saas-admin-form saas-admin-inline-form" onSubmit={(event) => void submitAction(event, {
                        action: "subscription.update",
                        organizationId: selectedTenant.id,
                        ...subscriptionForm,
                        currentPeriodEnd: subscriptionForm.currentPeriodEnd
                          ? new Date(subscriptionForm.currentPeriodEnd).toISOString()
                          : "",
                      })}>
                        <label>Plan<select required value={subscriptionForm.planId} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, planId: event.target.value })}>
                          {plans.map((plan) => <option key={plan.id} value={plan.id} disabled={!plan.active}>{plan.name}{plan.active ? "" : " (inactive)"}</option>)}
                        </select></label>
                        <label>Status<select value={subscriptionForm.status} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, status: event.target.value })}>
                          {subscriptionStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
                        </select></label>
                        <label>Period end<input type="datetime-local" value={subscriptionForm.currentPeriodEnd} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, currentPeriodEnd: event.target.value })} /></label>
                        <label className="saas-admin-checkbox"><input type="checkbox" checked={subscriptionForm.cancelAtPeriodEnd} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, cancelAtPeriodEnd: event.target.checked })} />Cancel at period end</label>
                        <button className="button primary" disabled={busy || !plans.some((plan) => String(plan.id) === subscriptionForm.planId && plan.active)}>Save subscription record</button>
                      </form>
                      <p className="saas-admin-warning">This form changes the local subscription record only. Use Stripe for charges, refunds, or Stripe-side subscription changes; invoice history is available in Billing overview.</p>
                    </section>}
                  </>
                ) : <section className="saas-card saas-empty-state"><strong>{visibleTenants.length ? "Select a tenant" : activePanel === "subscriptions" ? "No subscription selected" : "No tenant selected"}</strong></section>}
              </div>
            </section>
          )}

          {activePanel === "public-stores" && (
            <section className="saas-card saas-admin-users">
              <div className="saas-section-heading">
                <div>
                  <span className="muted">PUBLIC VISIBILITY</span>
                  <h2>Storefronts shown to visitors</h2>
                </div>
                <span>{filteredPublicStores.length} / {data.publicStores.length} stores</span>
              </div>
              <p className="saas-admin-warning">
                Disabling a storefront hides it from the directory, homepage, sitemap, product pages, and public API. The platform restriction overrides the owner’s publish setting; store and inventory data remain unchanged.
              </p>
              <label className="search-field saas-admin-search">
                <span aria-hidden="true">⌕</span>
                <input
                  type="search"
                  aria-label="Search public stores"
                  placeholder="Search store, tenant, owner, or URL slug…"
                  value={publicStoreSearch}
                  onChange={(event) => setPublicStoreSearch(event.target.value)}
                />
              </label>
              {!filteredPublicStores.length ? (
                <div className="saas-empty-state">
                  <strong>{data.publicStores.length ? "No matching stores" : "No public storefronts configured"}</strong>
                </div>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr><th>Store</th><th>Tenant / owner</th><th>Products</th><th>Visibility</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {filteredPublicStores.map((store) => (
                        <tr key={store.id}>
                          <td>
                            <strong>{store.name}</strong>
                            <br />
                            <small>/{store.slug}</small>
                            {store.public_enabled && store.published && (
                              <>
                                {" · "}
                                <Link href={`/store/${store.slug}`} target="_blank" rel="noreferrer">Open public page</Link>
                              </>
                            )}
                          </td>
                          <td>{store.organization_name}<br /><small>{store.owner_email}</small></td>
                          <td>{displayNumber(store.product_count)}</td>
                          <td>
                            <span className={`saas-admin-status ${store.public_enabled && store.published ? "active" : "suspended"}`}>
                              {!store.public_enabled ? "Disabled by admin" : store.published ? "Public" : "Not published"}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`button${store.public_enabled && store.published ? "" : " primary"}`}
                              disabled={busy}
                              aria-label={`${store.public_enabled && store.published ? "Disable" : "Enable"} public listing for ${store.name}`}
                              onClick={() => void runQuickAction({
                                action: "storefront.publish.update",
                                storefrontId: store.id,
                                publicEnabled: !(store.public_enabled && store.published),
                              })}
                            >
                              {store.public_enabled && store.published ? "Disable public listing" : "Enable public store"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activePanel === "users" && (
            <section className="saas-card saas-admin-users">
              <div className="saas-section-heading">
                <div><span className="muted">PLATFORM ACCOUNTS</span><h2>Users and tenant access</h2></div>
                <span>{filteredUsers.length} / {data.users.length} users</span>
              </div>
              <label className="search-field saas-admin-search">
                <span aria-hidden="true">⌕</span>
                <input type="search" aria-label="Search users" placeholder="Search name, email, tenant…" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} />
              </label>
              {!filteredUsers.length ? (
                <div className="saas-empty-state"><strong>{data.users.length ? "No matching users" : "No user accounts found"}</strong></div>
              ) : (
                <div className="saas-admin-user-list">
                  {filteredUsers.map((platformUser) => (
                    <article className="saas-admin-user-card" key={platformUser.id}>
                      <div className="saas-admin-user-heading">
                        <span className="saas-catalog-product-mark">{platformUser.name.slice(0, 1).toUpperCase()}</span>
                        <span><strong>{platformUser.name}</strong><small>{platformUser.email}</small></span>
                        <span className={`saas-admin-status ${platformUser.email_verified_at ? "active" : "suspended"}`}>
                          {platformUser.email_verified_at ? "Verified" : "Unverified"}
                        </span>
                      </div>
                      <div className="saas-admin-user-meta">
                        <span>Joined<strong>{displayDate(platformUser.created_at)}</strong></span>
                        <span>Active memberships<strong>{displayNumber(platformUser.active_membership_count)}</strong></span>
                      </div>
                      <form
                        className="saas-admin-membership-row"
                        onSubmit={(event) => void submitAction(event, {
                          action: "user.platform-admin.update",
                          userId: platformUser.id,
                          isPlatformAdmin: !platformUser.is_platform_admin,
                        })}
                      >
                        <span>
                          <strong>Super Admin access</strong>
                          <small>
                            {platformUser.is_platform_admin
                              ? platformUser.is_environment_admin
                                ? "Database administrator · also in development allowlist"
                                : "Database administrator"
                              : platformUser.is_environment_admin
                                ? "Development environment allowlist"
                                : "Standard account"}
                          </small>
                        </span>
                        <span className={`saas-admin-status ${platformUser.is_platform_admin || platformUser.is_environment_admin ? "active" : "suspended"}`}>
                          {platformUser.is_platform_admin || platformUser.is_environment_admin ? "Super Admin" : "Standard"}
                        </span>
                        {platformUser.is_environment_admin && !platformUser.is_platform_admin ? (
                          <span className="saas-admin-owner-label">Managed by development environment</span>
                        ) : (
                          <button
                            type="submit"
                            className={`button${platformUser.is_platform_admin ? "" : " primary"}`}
                            disabled={busy || !platformUser.email_verified_at || (platformUser.is_platform_admin && Number(platformUser.id) === user.id)}
                          >
                            {platformUser.is_platform_admin ? "Revoke Super Admin" : "Make Super Admin"}
                          </button>
                        )}
                      </form>
                      <div className="saas-admin-user-organizations">
                        <strong>Tenant memberships</strong>
                        {!platformUser.organizations.length ? (
                          <span className="saas-admin-user-empty">No tenant memberships</span>
                        ) : platformUser.organizations.map((organization) => (
                          <form
                            className="saas-admin-membership-row"
                            key={organization.organizationId}
                            onSubmit={(event) => void submitAction(event, {
                              action: "user.membership.update",
                              userId: platformUser.id,
                              organizationId: organization.organizationId,
                              status: organization.membershipStatus === "active" ? "suspended" : "active",
                            })}
                          >
                            <span><strong>{organization.organizationName}</strong><small>{organization.organizationSlug}</small></span>
                            <span className={`saas-admin-status ${organization.membershipStatus}`}>
                              {organization.membershipStatus}
                            </span>
                            {organization.isOwner ? (
                              <span className="saas-admin-owner-label">Owner</span>
                            ) : (
                              <button
                                type="submit"
                                className={`button${organization.membershipStatus === "active" ? "" : " primary"}`}
                                disabled={busy || !["active", "suspended"].includes(organization.membershipStatus)}
                              >
                                {organization.membershipStatus === "active" ? "Suspend access" : "Reactivate"}
                              </button>
                            )}
                          </form>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activePanel === "plans" && (
            <section className="saas-admin-plans">
              <div className="saas-card saas-admin-plan-list">
                <div className="saas-panel-heading"><strong>Plans</strong><button type="button" className="text-button" onClick={startNewPlan}>+ New plan</button></div>
                {plans.map((plan) => (
                  <button
                    type="button"
                    key={plan.id}
                    className={`saas-admin-plan-row${String(plan.id) === selectedPlanId ? " selected" : ""}`}
                    onClick={() => { setEditingPlanId(""); setSelectedPlanId(String(plan.id)); }}
                  >
                    <span><strong>{plan.name}</strong><small>{plan.key}</small></span>
                    <span className={`saas-admin-status ${plan.active ? "active" : "suspended"}`}>{plan.active ? "Active" : "Inactive"}</span>
                    <span>{plan.prices.filter((price) => price.active).length} price mappings</span>
                    <span className="text-button" onClick={(event) => { event.stopPropagation(); editPlan(plan); }}>Edit</span>
                  </button>
                ))}
              </div>
              <section className="saas-card saas-admin-plan-editor">
                <div className="saas-section-heading"><div><span className="muted">PLAN CONFIGURATION</span><h2>{editingPlanId === "new" ? "Create plan" : editingPlanId ? "Edit plan" : selectedPlan?.name ?? "Select a plan"}</h2></div></div>
                {editingPlanId || selectedPlan ? (
                  <form className="saas-admin-form" onSubmit={(event) => void submitAction(event, {
                    action: "plan.save",
                    ...(editingPlanId && editingPlanId !== "new" ? { planId: editingPlanId } : {}),
                    key: planForm.key,
                    name: planForm.name,
                    description: planForm.description,
                    monthlyPrice: planForm.monthly_price,
                    yearlyPrice: planForm.yearly_price === "" ? null : planForm.yearly_price,
                    currency: planForm.currency,
                    featured: planForm.featured,
                    active: planForm.active,
                    sortOrder: planForm.sort_order,
                    features: planForm.features.map((feature) => ({
                      ...feature,
                      limit: feature.limit === "" ? null : feature.limit,
                    })),
                    prices: planForm.prices,
                  })}>
                    <div className="saas-admin-form-grid">
                      <label>Plan key<input required pattern="[a-z0-9][a-z0-9_-]{1,39}" value={planForm.key} onChange={(event) => setPlanForm({ ...planForm, key: event.target.value.toLowerCase() })} /></label>
                      <label>Display name<input required maxLength={100} value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} /></label>
                      <label className="saas-plan-description">Public description<input required maxLength={500} value={planForm.description} onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })} /></label>
                      <label>Monthly price<input required type="number" min="0" max="99999999.99" step="0.01" value={planForm.monthly_price} onChange={(event) => setPlanForm({ ...planForm, monthly_price: event.target.value === "" ? "" : Number(event.target.value) })} /></label>
                      <label>Yearly price<input type="number" min="0" max="99999999.99" step="0.01" value={planForm.yearly_price ?? ""} onChange={(event) => setPlanForm({ ...planForm, yearly_price: event.target.value === "" ? null : Number(event.target.value) })} placeholder="Not offered" /></label>
                      <label>Currency<input required maxLength={3} minLength={3} value={planForm.currency} onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value.toUpperCase() })} /></label>
                      <label>Sort order<input required type="number" min="0" max="32767" value={planForm.sort_order} onChange={(event) => setPlanForm({ ...planForm, sort_order: Number(event.target.value) })} /></label>
                      <label className="saas-admin-checkbox"><input type="checkbox" checked={planForm.active} onChange={(event) => setPlanForm({ ...planForm, active: event.target.checked })} />Plan is active</label>
                      <label className="saas-admin-checkbox"><input type="checkbox" checked={planForm.featured} onChange={(event) => setPlanForm({ ...planForm, featured: event.target.checked })} />Feature this plan publicly</label>
                    </div>
                    <fieldset className="saas-plan-feature-editor">
                      <legend>Features and limits</legend>
                      <div className="saas-plan-feature-head"><span>Feature</span><span>Enabled</span><span>Limit (blank = unlimited)</span></div>
                      {planForm.features.map((feature, index) => (
                        <div className={`saas-plan-feature-row${["barcode_scanning", "public_store"].includes(feature.key) ? " saas-plan-feature-toggle" : ""}`} key={feature.key}>
                          <strong>{featureLabels[feature.key] ?? feature.key}</strong>
                          <input aria-label={`${feature.key} enabled`} type="checkbox" checked={feature.enabled} onChange={(event) => setPlanForm((current) => ({
                            ...current,
                            features: current.features.map((item, itemIndex) => itemIndex === index ? { ...item, enabled: event.target.checked } : item),
                          }))} />
                          {["barcode_scanning", "public_store"].includes(feature.key)
                            ? <span>{feature.enabled ? "Included" : "Not included"}</span>
                            : <input aria-label={`${feature.key} limit`} type="number" min="1" value={feature.limit ?? ""} onChange={(event) => setPlanForm((current) => ({
                              ...current,
                              features: current.features.map((item, itemIndex) => itemIndex === index ? { ...item, limit: event.target.value } : item),
                            }))} placeholder="Unlimited" />}
                        </div>
                      ))}
                    </fieldset>
                    <div className="saas-admin-price-editor">
                      <div className="saas-panel-heading"><strong>Stripe price mappings</strong><button type="button" className="text-button" onClick={() => setPlanForm((current) => ({
                        ...current,
                        prices: [...current.prices, { stripePriceId: "", currency: "USD", interval: "month", active: true }],
                      }))}>+ Add price</button></div>
                      {planForm.prices.map((price, index) => (
                        <div className="saas-plan-price-row" key={`${price.id ?? "new"}-${index}`}>
                          <label>Stripe price ID<input value={price.stripePriceId} placeholder="price_…" onChange={(event) => setPlanForm((current) => ({
                            ...current, prices: current.prices.map((item, itemIndex) => itemIndex === index ? { ...item, stripePriceId: event.target.value } : item),
                          }))} /></label>
                          <label>Currency<input maxLength={3} value={price.currency} onChange={(event) => setPlanForm((current) => ({
                            ...current, prices: current.prices.map((item, itemIndex) => itemIndex === index ? { ...item, currency: event.target.value.toUpperCase() } : item),
                          }))} /></label>
                          <label>Interval<select value={price.interval} onChange={(event) => setPlanForm((current) => ({
                            ...current, prices: current.prices.map((item, itemIndex) => itemIndex === index ? { ...item, interval: event.target.value as "month" | "year" } : item),
                          }))}><option value="month">Monthly</option><option value="year">Yearly</option></select></label>
                          <button type="button" className="text-button danger-text" onClick={() => setPlanForm((current) => ({
                            ...current, prices: current.prices.filter((_, itemIndex) => itemIndex !== index),
                          }))}>Remove</button>
                        </div>
                      ))}
                    </div>
                    <p className="saas-admin-warning">Price IDs are mappings only. Adding them here does not create products or prices in Stripe.</p>
                    <div className="saas-admin-actions">
                      <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save plan"}</button>
                      <button type="button" className="button" onClick={() => { setEditingPlanId(""); setPlanForm(selectedPlan ? { ...selectedPlan, features: [...selectedPlan.features], prices: [...selectedPlan.prices] } : emptyPlan()); }}>Cancel edits</button>
                    </div>
                  </form>
                ) : <div className="saas-empty-state"><strong>Select a plan to edit</strong></div>}
              </section>
            </section>
          )}

          {activePanel === "activity" && (
            <section className="saas-management-stack">
              <div className="saas-card">
                <div className="saas-section-heading"><div><span className="muted">ADMIN AUDIT LOG</span><h2>Recent platform changes</h2></div><span>{data.activity.length} events</span></div>
                {!data.activity.length ? <div className="saas-empty-state"><strong>No platform changes recorded</strong><span>Administrative changes will be audited here.</span></div> : (
                  <div className="saas-table-wrap"><table className="saas-table">
                    <thead><tr><th>Action</th><th>Resource</th><th>Admin</th><th>Details</th><th>Date</th></tr></thead>
                    <tbody>{data.activity.map((event) => (
                      <tr key={String(event.id)}>
                        <td>{String(event.action)}</td>
                        <td>{String(event.resource_type)} #{String(event.resource_id)}</td>
                        <td>{String(event.actor_name ?? "System")}</td>
                        <td><code>{JSON.stringify(event.metadata ?? {})}</code></td>
                        <td>{displayDate(event.created_at)}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </div>
              <div className="saas-card">
                <div className="saas-section-heading"><div><span className="muted">STRIPE WEBHOOKS</span><h2>Recent webhook events</h2></div><span>{data.webhookEvents.length} events</span></div>
                {!data.webhookEvents.length ? <div className="saas-empty-state"><strong>No webhook events recorded</strong><span>Stripe webhook ingestion is not configured in this build.</span></div> : (
                  <div className="saas-table-wrap"><table className="saas-table">
                    <thead><tr><th>Event</th><th>Type</th><th>Received</th><th>Processed</th></tr></thead>
                    <tbody>{data.webhookEvents.map((event) => (
                      <tr key={String(event.id)}>
                        <td>{String(event.id)}</td><td>{String(event.event_type)}</td>
                        <td>{displayDate(event.received_at)}</td><td>{displayDate(event.processed_at)}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </div>
            </section>
          )}
        </>
      )}
      </div>
      </div>
    </main>
  );
}
