import { redirect } from "next/navigation";
import { SaasManagement } from "@/components/SaasManagement";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasStoresPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("stores.manage")) redirect("/app");
  return <SaasManagement user={user} mode="stores" />;
}
