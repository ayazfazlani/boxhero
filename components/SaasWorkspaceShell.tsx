"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SaasUser } from "@/lib/saas-auth";

type StoreLocation = { id: string; name: string; city: string | null; is_default: boolean };

type StoreSelection = {
  selectedStoreId: number;
  setSelectedStoreId: (storeId: number) => void;
  selectedLocationId: string;
  setSelectedLocationId: (locationId: string) => void;
};

const StoreSelectionContext = createContext<StoreSelection | null>(null);

export function useSaasStoreSelection(fallbackStoreId: number) {
  return useContext(StoreSelectionContext) ?? {
    selectedStoreId: fallbackStoreId,
    setSelectedStoreId: () => { },
    selectedLocationId: "",
    setSelectedLocationId: () => { },
  };
}

const links: Array<{
  href: string;
  title: string;
  icon: string;
  permission: string | null;
  organizationPermission?: boolean;
  adminOnly?: boolean;
}> = [
    { href: "/app", title: "Dashboard", icon: "⌂", permission: null },
    { href: "/app/catalog", title: "Products", icon: "▦", permission: "catalog.read" },
    { href: "/app/labels", title: "Bulk labels", icon: "▤", permission: "catalog.read" },
    { href: "/app/stock-in", title: "Stock In", icon: "↗", permission: "inventory.read" },
    { href: "/app/stock-out", title: "Stock Out", icon: "↙", permission: "inventory.read" },
    { href: "/app/adjust", title: "Adjust", icon: "±", permission: "inventory.read" },
    { href: "/app/transactions", title: "Transactions", icon: "⇄", permission: "inventory.read" },
    { href: "/app/orders", title: "Orders", icon: "▣", permission: "inventory.read" },
    { href: "/app/analytics", title: "Analytics", icon: "▥", permission: "inventory.read" },
    { href: "/app/reports", title: "Sales Reports", icon: "▤", permission: "inventory.read" },
    { href: "/app/summary", title: "Summary", icon: "◫", permission: "inventory.read" },
    { href: "/app/stores", title: "Stores", icon: "⌖", permission: "stores.manage" },
    { href: "/app/admin", title: "Admin", icon: "⚙", permission: null, adminOnly: true },
  ];

const mobileNavigationHrefs = ["/app", "/app/catalog", "/app/orders", "/app/transactions"];

export function SaasWorkspaceShell({
  user,
  children,
}: {
  user: SaasUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [resendingVerification, setResendingVerification] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [locations, setLocations] = useState<StoreLocation[]>([]);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [selectedLocationId, setSelectedLocationIdState] = useState("");
  const locationsRequestRef = useRef(0);
  const [selectedStoreId, setSelectedStoreIdState] = useState(() => {
    if (typeof window !== "undefined") {
      const savedStoreId = Number(window.localStorage.getItem("saas-selected-store"));
      if (user.stores.some((store) => store.id === savedStoreId)) {
        return savedStoreId;
      }
    }
    return user.stores[0]?.id ?? 0;
  });

  useEffect(() => {
    const savedStoreId = Number(window.localStorage.getItem("saas-selected-store"));
    if (user.stores.some((store) => store.id === savedStoreId)) {
      setSelectedStoreIdState(savedStoreId);
    }
  }, [user.stores]);

  function setSelectedStoreId(storeId: number) {
    if (!user.stores.some((store) => store.id === storeId)) return;
    locationsRequestRef.current += 1;
    setSelectedStoreIdState(storeId);
    setLocations([]);
    setSelectedLocationIdState("");
    window.localStorage.setItem("saas-selected-store", String(storeId));
  }

  const selectedStore = user.stores.find((store) => store.id === selectedStoreId) ?? user.stores[0];
  const canReadLocations = Boolean(selectedStore && [
    "inventory.read",
    "catalog.read",
    "inventory.manage",
    "stores.manage",
  ].some((permission) =>
    user.organizationPermissions.includes(permission) || selectedStore.permissions.includes(permission)
  ));

  useEffect(() => {
    const requestId = ++locationsRequestRef.current;
    if (!selectedStore || !canReadLocations) {
      setLocations([]);
      setSelectedLocationIdState("");
      setLocationLoading(false);
      setLocationError("");
      return;
    }

    setLocationLoading(true);
    setLocationError("");
    void fetch(`/api/saas/locations?storeId=${selectedStore.id}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load store locations.");
        if (!Array.isArray(result.locations)) throw new Error("The locations response was invalid.");
        const nextLocations = result.locations as StoreLocation[];
        if (requestId !== locationsRequestRef.current) return;
        const savedLocationId = window.localStorage.getItem(`saas-selected-location-${selectedStore.id}`);
        const selectedLocation = nextLocations.find((location) => location.id === savedLocationId)
          ?? nextLocations.find((location) => location.is_default)
          ?? nextLocations[0];
        setLocations(nextLocations);
        setSelectedLocationIdState(selectedLocation?.id ?? "");
        if (selectedLocation) {
          window.localStorage.setItem(`saas-selected-location-${selectedStore.id}`, selectedLocation.id);
        }
      })
      .catch((error: unknown) => {
        if (requestId !== locationsRequestRef.current) return;
        setLocations([]);
        setSelectedLocationIdState("");
        setLocationError(error instanceof Error ? error.message : "Could not load store locations.");
      })
      .finally(() => {
        if (requestId === locationsRequestRef.current) setLocationLoading(false);
      });

    return () => {
      if (requestId === locationsRequestRef.current) locationsRequestRef.current += 1;
    };
  }, [canReadLocations, selectedStore]);

  function setSelectedLocationId(locationId: string) {
    const location = locations.find((candidate) => candidate.id === locationId);
    if (!location || !selectedStore) return;
    setSelectedLocationIdState(location.id);
    window.localStorage.setItem(`saas-selected-location-${selectedStore.id}`, location.id);
  }

  const canAccessAdmin = [
    "team.manage",
    "billing.manage",
    "stores.manage",
  ].some((permission) => user.organizationPermissions.includes(permission));
  const visibleLinks = links.filter((link) => link.adminOnly
    ? canAccessAdmin
    : !link.permission || (link.organizationPermission
      ? user.organizationPermissions.includes(link.permission)
      : user.permissions.includes(link.permission)));
  const mobileLinks = visibleLinks.filter((link) => mobileNavigationHrefs.includes(link.href));
  const isMobileQuickLink = mobileLinks.some((link) => pathname === link.href || pathname.startsWith(`${link.href}/`));

  async function resendVerification() {
    setResendingVerification(true);
    setVerificationError("");
    setVerificationMessage("");
    try {
      const response = await fetch("/api/saas/auth/verification/resend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: user.email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not resend verification email.");
      setVerificationMessage(result.message);
    } catch (error) {
      setVerificationError(
        error instanceof Error ? error.message : "Could not resend verification email."
      );
    } finally {
      setResendingVerification(false);
    }
  }

  async function logout() {
    setLogoutError("");
    try {
      const response = await fetch("/api/saas/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  async function switchOrganization(organizationId: number) {
    if (organizationId === user.organization.id) return;
    setAccountError("");
    setSwitchingAccount(true);
    try {
      const response = await fetch("/api/saas/auth/switch-organization", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not switch business account.");
      window.localStorage.removeItem("saas-selected-store");
      router.replace("/app");
      router.refresh();
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not switch business account.");
    } finally {
      setSwitchingAccount(false);
    }
  }

  return (
    <StoreSelectionContext.Provider value={{
      selectedStoreId: selectedStore?.id ?? 0,
      setSelectedStoreId,
      selectedLocationId,
      setSelectedLocationId,
    }}>
      <div className={`saas-app-shell${menuOpen ? " menu-open" : ""}`}>
        <button
          className="saas-mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          aria-controls="saas-workspace-sidebar"
        >
          ☰
        </button>
        <button
          className="saas-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
        <aside className="saas-sidebar" id="saas-workspace-sidebar">
          <Link className="saas-brand" href="/app" onClick={() => setMenuOpen(false)}>
            {user.organization.brand_logo_url ? (
              <img src={user.organization.brand_logo_url} alt="" width={38} height={38} />
            ) : (
              <span className="saas-brand-mark" aria-hidden="true">
                {user.organization.name.trim().slice(0, 1).toUpperCase()}
              </span>
            )}
            <span><strong>{user.organization.name}</strong><small>{user.organization.plan} plan</small></span>
          </Link>
          <div className="saas-nav-caption">WORKSPACE</div>
          <nav className="saas-nav-list" aria-label="Business workspace">
            {visibleLinks.map((link) => {
              const active = pathname === link.href ||
                (link.href === "/app/admin" && pathname.startsWith("/app/admin/"));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`saas-nav-item${active ? " active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="saas-nav-icon" aria-hidden="true">{link.icon}</span>
                  {link.title}
                </Link>
              );
            })}
            {user.isPlatformAdmin && (
              <Link
                href="/platform-admin"
                onClick={() => setMenuOpen(false)}
                className={`saas-nav-item${pathname === "/platform-admin" ? " active" : ""}`}
                style={{ marginTop: 8, borderTop: "1px solid var(--border)", paddingTop: 8, color: "var(--primary)", fontWeight: 700 }}
              >
                <span className="saas-nav-icon" aria-hidden="true">★</span>
                Super Admin
              </Link>
            )}
          </nav>
          <div className="saas-sidebar-bottom">
            <span className="saas-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="saas-user-summary"><strong>{user.name}</strong><small>{user.organization.plan}</small></span>
            <button className="icon-button" onClick={() => void logout()} title="Sign out" aria-label="Sign out">↪</button>
          </div>
          {logoutError && <p className="saas-sidebar-error" role="alert">{logoutError}</p>}
        </aside>
        <main className="saas-app-content">
          <header className="saas-topbar">
            <div className="saas-topbar-context">
              <span>Inventory management</span>
              <div className="saas-topbar-selectors">
                {user.stores.length > 1 ? (
                  <select
                    className="saas-store-switcher"
                    aria-label="Switch store"
                    value={selectedStore?.id ?? ""}
                    onChange={(event) => setSelectedStoreId(Number(event.target.value))}
                  >
                    {user.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
                  </select>
                ) : (
                  <strong>{selectedStore?.name ?? user.organization.name}</strong>
                )}
                {locationLoading ? (
                  <span className="saas-topbar-location-state" role="status">Loading location…</span>
                ) : locations.length > 1 ? (
                  <select
                    className="saas-location-switcher"
                    aria-label="Switch location"
                    value={selectedLocationId}
                    onChange={(event) => setSelectedLocationId(event.target.value)}
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""}</option>
                    ))}
                  </select>
                ) : locations[0] ? (
                  <span className="saas-current-location">{locations[0].name}</span>
                ) : null}
                {locationError && <span className="saas-topbar-location-error" role="alert">{locationError}</span>}
              </div>
            </div>
            <div className="saas-topbar-user">
              {user.organizations.length > 1 && (
                <select
                  className="saas-account-switcher"
                  aria-label="Switch business account"
                  value={user.organization.id}
                  disabled={switchingAccount}
                  onChange={(event) => void switchOrganization(Number(event.target.value))}
                >
                  {user.organizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>{organization.name}</option>
                  ))}
                </select>
              )}
              <span aria-hidden="true" />{user.name}
            </div>
          </header>
          {!user.emailVerified && (
            <section className="saas-email-verification-banner" aria-labelledby="saas-verification-title">
              <div>
                <strong id="saas-verification-title">Your free account is ready. Verify your email when convenient.</strong>
                <p>Your free Starter plan is already active. Email verification helps with account recovery.</p>
                {verificationMessage && <small role="status">{verificationMessage}</small>}
                {verificationError && <small className="error-text" role="alert">{verificationError}</small>}
              </div>
              <button
                className="button"
                type="button"
                disabled={resendingVerification}
                onClick={() => void resendVerification()}
              >
                {resendingVerification ? "Sending…" : "Resend verification email"}
              </button>
            </section>
          )}
          {accountError && <p className="saas-sidebar-error saas-account-switch-error" role="alert">{accountError}</p>}
          <div className="saas-page-content">{children}</div>
        </main>
        <nav className="mobile-bottom-nav saas-mobile-bottom-nav" aria-label="Quick navigation">
          {mobileLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link key={link.href} href={link.href} className={`mobile-bottom-nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                <span className="mobile-bottom-nav-icon" aria-hidden="true">{link.icon}</span>
                <span>{link.title}</span>
              </Link>
            );
          })}
          <button className={`mobile-bottom-nav-item${menuOpen || !isMobileQuickLink ? " active" : ""}`} type="button" aria-expanded={menuOpen} aria-controls="saas-workspace-sidebar" onClick={() => setMenuOpen((open) => !open)}>
            <span className="mobile-bottom-nav-icon" aria-hidden="true">•••</span>
            <span>More</span>
          </button>
        </nav>
      </div>
    </StoreSelectionContext.Provider>
  );
}
