import { redirect } from "next/navigation";
import { SaasReports } from "@/components/SaasReports";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasReportsPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/saas/login");

  return (
    <SaasWorkspaceShell user={user}>
      <SaasReports user={user} />
    </SaasWorkspaceShell>
  );
}
