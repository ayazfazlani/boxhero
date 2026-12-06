import { redirect } from "next/navigation";
import { SaasBilling } from "@/components/SaasBilling";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasBillingPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.organizationPermissions.includes("billing.manage")) redirect("/app");
  return (
    <SaasWorkspaceShell user={user}>
      <SaasBilling />
    </SaasWorkspaceShell>
  );
}
