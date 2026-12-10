"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SaasUser } from "@/lib/saas-auth";

const adminLinks = [
  { href: "/app/admin/team", label: "Team & permissions", icon: "♙", permission: "team.manage" },
  { href: "/app/admin/plans", label: "Plans & billing", icon: "＄", permission: "billing.manage" },
  { href: "/app/admin/business", label: "Business settings", icon: "⚙", permission: "stores.manage" },
] as const;

export function SaasAdminSidebar({ user }: { user: SaasUser }) {
  const pathname = usePathname();
  const accessibleLinks = adminLinks.filter(({ permission }) =>
    user.organizationPermissions.includes(permission)
  );

  return (
    <nav className="saas-inner-sidebar" aria-label="Admin settings">
      <span className="saas-inner-sidebar-heading">ADMIN</span>
      {accessibleLinks.map(({ href, label, icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={`saas-inner-nav-item${active ? " active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span aria-hidden="true">{icon}</span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
