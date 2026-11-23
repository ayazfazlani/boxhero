import { redirect } from "next/navigation";
import { SaasManagement } from "@/components/SaasManagement";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasTeamPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/saas/login");
  if (!user.organizationPermissions.includes("team.manage")) redirect("/saas");
  return (
    <SaasWorkspaceShell user={user}>
      <SaasManagement user={user} mode="team" />
    </SaasWorkspaceShell>
  );
}
