import { redirect } from "next/navigation";
import { SaasAdminSidebar } from "@/components/SaasAdminSidebar";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await currentSaasUser();
  if (!user) redirect("/login");

  const canAccessAdmin = [
    "team.manage",
    "billing.manage",
    "stores.manage",
  ].some((permission) => user.organizationPermissions.includes(permission));
  if (!canAccessAdmin) redirect("/app");

  return (
    <div className="saas-inner-workspace">
      <SaasAdminSidebar user={user} />
      <div className="saas-inner-content">{children}</div>
    </div>
  );
}
