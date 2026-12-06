"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { SaasUser } from "@/lib/saas-auth";

type StoreSelection = {
  selectedStoreId: number;
  setSelectedStoreId: (storeId: number) => void;
};

const StoreSelectionContext = createContext<StoreSelection | null>(null);

export function useSaasStoreSelection(fallbackStoreId: number) {
  return useContext(StoreSelectionContext) ?? {
    selectedStoreId: fallbackStoreId,
    setSelectedStoreId: () => { },
  };
}

const links: Array<{
  href: string;
  title: string;
  icon: string;
  permission: string | null;
  organizationPermission?: boolean;
}> = [
    { href: "/app", title: "Dashboard", icon: "⌂", permission: null },
    { href: "/app/catalog", title: "Products", icon: "▦", permission: "catalog.read" },
    { href: "/app/labels", title: "Bulk labels", icon: "▤", permission: "catalog.read" },
    { href: "/app/stock-in", title: "Stock In", icon: "↗", permission: "inventory.read" },
    { href: "/app/stock-out", title: "Stock Out", icon: "↙", permission: "inventory.read" },
    { href: "/app/adjust", title: "Adjust", icon: "±", permission: "inventory.read" },
    { href: "/app/transactions", title: "Transactions", icon: "⇄", permission: "inventory.read" },
    { href: "/app/analytics", title: "Analytics", icon: "▥", permission: "inventory.read" },
    { href: "/app/reports", title: "Sales Reports", icon: "▤", permission: "inventory.read" },
    { href: "/app/summary", title: "Summary", icon: "◫", permission: "inventory.read" },
    { href: "/app/stores", title: "Stores", icon: "⌖", permission: "stores.manage" },
    { href: "/app/team", title: "Team & roles", icon: "♙", permission: "team.manage", organizationPermission: true },
    { href: "/app/billing", title: "Plans & billing", icon: "＄", permission: "billing.manage", organizationPermission: true },
    { href: "/app/settings", title: "Settings", icon: "⚙", permission: "stores.manage", organizationPermission: true },
  ];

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
  const [switchingAccount, setSwitchingAccount] = useState(false);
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
    setSelectedStoreIdState(storeId);
    window.localStorage.setItem("saas-selected-store", String(storeId));
  }

  const selectedStore = user.stores.find((store) => store.id === selectedStoreId) ?? user.stores[0];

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
    <StoreSelectionContext.Provider value={{ selectedStoreId: selectedStore?.id ?? 0, setSelectedStoreId }}>
      <div className={`saas-app-shell${menuOpen ? " menu-open" : ""}`}>
        <button
          className="saas-mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
        >
          ☰
        </button>
        <button
          className="saas-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
        <aside className="saas-sidebar">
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
            {links
              .filter((link) => !link.permission || (link.organizationPermission
                ? user.organizationPermissions.includes(link.permission)
                : user.permissions.includes(link.permission)))
              .map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`saas-nav-item${pathname === link.href ? " active" : ""}`}
                  aria-current={pathname === link.href ? "page" : undefined}
                >
                  <span className="saas-nav-icon" aria-hidden="true">{link.icon}</span>
                  {link.title}
                </Link>
              ))}
            {user.isPlatformAdmin && (
              <Link
                href="/platform-admin"
                onClick={() => setMenuOpen(false)}
                className={`saas-nav-item${pathname === "/platform-admin" ? " active" : ""}`}
                style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 12, color: "var(--primary)", fontWeight: 700 }}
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
            <div>
              <span>Inventory management</span>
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
          {accountError && <p className="saas-sidebar-error saas-account-switch-error" role="alert">{accountError}</p>}
          <div className="saas-page-content">{children}</div>
        </main>
      </div>
    </StoreSelectionContext.Provider>
  );
}
