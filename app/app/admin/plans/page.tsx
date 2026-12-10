import { redirect } from "next/navigation";
import { SaasBilling } from "@/components/SaasBilling";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.organizationPermissions.includes("billing.manage")) redirect("/app/admin");
  return <SaasBilling />;
}
