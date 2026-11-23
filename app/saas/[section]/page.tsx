import { notFound, redirect } from "next/navigation";
import { SaasOperations } from "@/components/SaasOperations";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

const sections = [
  "stock-in",
  "stock-out",
  "adjust",
  "transactions",
  "analytics",
  "summary",
] as const;
type Section = (typeof sections)[number];

export default async function SaasSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const [{ section }, user] = await Promise.all([params, currentSaasUser()]);
  if (!user) redirect("/saas/login");
  if (!sections.includes(section as Section)) notFound();
  return (
    <SaasWorkspaceShell user={user}>
      <SaasOperations
        user={user}
        section={section as Section}
      />
    </SaasWorkspaceShell>
  );
}
