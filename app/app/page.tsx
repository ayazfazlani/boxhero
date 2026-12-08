import { redirect } from "next/navigation";
import { currentSaasUser } from "@/lib/saas-auth";
import { SaasDashboard } from "@/components/SaasDashboard";

export const dynamic = "force-dynamic";

export default async function SaasHomePage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  return <SaasDashboard user={user} />;
}
