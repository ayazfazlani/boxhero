"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AppUser } from "@/lib/auth";
import { ReactNode, useEffect, useState } from "react";

const hasRole = (user: AppUser, role: string) => user.roles.includes("super admin") || user.roles.includes(role);
const can = (user: AppUser, permission: string) => hasRole(user, "super admin") || user.permissions.includes(permission);

const links = [
  { href: "/items", title: "Item List", icon: "▦", permission: "view items" },
  { href: "/stock-in", title: "Stock In", icon: "↗", permission: "view stock" },
  { href: "/stock-out", title: "Stock Out", icon: "↙", permission: "view stock" },
  { href: "/adjust", title: "Adjust", icon: "±", permission: "edit items" },
  { href: "/transactions", title: "Transactions", icon: "⇄", permission: "view stock" },
  { href: "/analytics", title: "Analytics", icon: "▥", permission: "view analytics" },
  { href: "/summary", title: "Summary", icon: "▤", permission: "view analytics" },
  { href: "/dashboard", title: "Dashboard", icon: "⌂", permission: "view analytics" },
];

export function Workspace({ user, children }: { user: AppUser; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [teams, setTeams] = useState<{ id: number; name: string }[]>([]);
  const [teamError, setTeamError] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState(user.current_team_id?.toString() ?? "");
  const [switchingTeam, setSwitchingTeam] = useState(false);
  const isSuperAdmin = hasRole(user, "super admin");
  const switchableTeams = isSuperAdmin ? teams : teams.filter((team) => user.team_ids.includes(team.id));

  useEffect(() => {
    setSelectedTeamId(user.current_team_id?.toString() ?? "");
  }, [user.current_team_id]);

  useEffect(() => {
    fetch("/api/teams", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load teams.");
        setTeams(result.teams);
      })
      .catch((error: unknown) => setTeamError(error instanceof Error ? error.message : "Could not load teams."));
  }, []);

  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  async function switchTeam(teamId: string) {
    setSwitchingTeam(true);
    setTeamError("");
    try {
      const response = await fetch("/api/teams/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ team_id: Number(teamId) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not switch teams.");
      setSelectedTeamId(String(result.user.current_team_id));
      router.refresh();
    } catch (error) {
      setTeamError(error instanceof Error ? error.message : "Could not switch teams.");
      setSelectedTeamId(user.current_team_id?.toString() ?? "");
    } finally {
      setSwitchingTeam(false);
    }
  }

  return (
    <div className={`app-shell ${menuOpen ? "menu-open" : ""}`}>
      <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">☰</button>
      <aside className="sidebar">
        <Link className="brand" href="/dashboard">
          <img
            src="/icons/android/android-launchericon-192-192.png"
            alt=""
            width={38}
            height={38}
            style={{ borderRadius: 4, objectFit: "contain" }}
          />
          <span><strong>{teams.find((team) => team.id === user.current_team_id)?.name ?? "POS for Shops"}</strong><small>INVENTORY</small></span>
        </Link>
        <div className="nav-caption">WORKSPACE</div>
        {switchableTeams.length > 1 && <label className="sidebar-store-switch">
          <span>Current store</span>
          <select aria-label="Switch store" disabled={switchingTeam} value={selectedTeamId} onChange={(event) => void switchTeam(event.target.value)}>
            {switchableTeams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}
          </select>
          {teamError && <small role="alert">{teamError}</small>}
        </label>}
        <nav className="nav-list" aria-label="Main navigation">
          {links.filter((link) => can(user, link.permission)).map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className={`nav-item ${pathname === link.href ? "active" : ""}`}>
              <span className="nav-icon">{link.icon}</span>{link.title}
            </Link>
          ))}
        </nav>
        {hasRole(user, "super admin") && (
          <>
            <div className="nav-caption nav-caption-spaced">ADMINISTRATION</div>
            <nav className="nav-list" aria-label="Administration">
              {[
                { href: "/admin", title: "Teams", icon: "◇" },
                { href: "/user", title: "Users & roles", icon: "♙" },
              ].map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className={`nav-item ${pathname === link.href ? "active" : ""}`}>
                  <span className="nav-icon">{link.icon}</span>{link.title}
                </Link>
              ))}
            </nav>
          </>
        )}
        <div className="sidebar-bottom">
          <div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
          <div className="user-summary"><strong>{user.name}</strong><small>{user.roles[0] || "Member"}</small></div>
          <button className="icon-button" onClick={logout} title="Sign out" aria-label="Sign out">↪</button>
        </div>
        <div className="powered-by">
          Powered by <a href="https://masofts.com" target="_blank" rel="noopener noreferrer">masofts.com</a>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div><span className="muted">Inventory management</span><strong>{user.current_team_id ? teams.find((team) => team.id === user.current_team_id)?.name || `Team #${user.current_team_id}` : "Unassigned inventory"}</strong></div>
          {teamError && <span className="muted team-error" role="status">{teamError}</span>}
          <div className="topbar-user"><span className="status-dot" />{user.name}</div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
