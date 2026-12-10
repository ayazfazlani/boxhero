import { redirect } from "next/navigation";
import { SaasManagement } from "@/components/SaasManagement";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AdminBusinessSettingsPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.organizationPermissions.includes("stores.manage")) redirect("/app/admin");
  return <SaasManagement user={user} mode="settings" />;
}
