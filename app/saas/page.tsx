import { redirect } from "next/navigation";
import { currentSaasUser } from "@/lib/saas-auth";
import { SaasDashboard } from "@/components/SaasDashboard";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";

export const dynamic = "force-dynamic";

export default async function SaasHomePage() {
  const user = await currentSaasUser();
  if (!user) redirect("/saas/login");
  return <SaasWorkspaceShell user={user}><SaasDashboard user={user} /></SaasWorkspaceShell>;
}
