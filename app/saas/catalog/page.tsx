import { redirect } from "next/navigation";
import { SaasCatalog } from "@/components/SaasCatalog";
import { currentSaasUser } from "@/lib/saas-auth";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";

export const dynamic = "force-dynamic";

export default async function SaasCatalogPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/saas/login");
  return <SaasWorkspaceShell user={user}><SaasCatalog user={user} /></SaasWorkspaceShell>;
}
