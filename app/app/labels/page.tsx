import { redirect } from "next/navigation";
import { SaasBulkLabels } from "@/components/SaasBulkLabels";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasLabelsPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  return <SaasWorkspaceShell user={user}><SaasBulkLabels user={user} /></SaasWorkspaceShell>;
}
