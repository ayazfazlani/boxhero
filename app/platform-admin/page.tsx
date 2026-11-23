import { redirect } from "next/navigation";
import { SaasSuperAdmin } from "@/components/SaasSuperAdmin";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/saas/login");
  if (!user.isPlatformAdmin) redirect("/saas");
  return <SaasSuperAdmin user={user} />;
}
