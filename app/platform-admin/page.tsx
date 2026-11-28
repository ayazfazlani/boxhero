import { redirect } from "next/navigation";
import { SaasSuperAdmin } from "@/components/SaasSuperAdmin";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.isPlatformAdmin) redirect("/app");
  return <SaasSuperAdmin user={user} />;
}
