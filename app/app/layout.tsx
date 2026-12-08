import { redirect } from "next/navigation";
import { SaasWorkspaceShell } from "@/components/SaasWorkspaceShell";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  return <SaasWorkspaceShell user={user}>{children}</SaasWorkspaceShell>;
}
