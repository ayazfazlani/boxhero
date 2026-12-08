import { redirect } from "next/navigation";
import { SaasReports } from "@/components/SaasReports";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasReportsPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");

  return <SaasReports user={user} />;
}
