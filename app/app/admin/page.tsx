import { redirect } from "next/navigation";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (user.organizationPermissions.includes("team.manage")) {
    redirect("/app/admin/team");
  }
  if (user.organizationPermissions.includes("billing.manage")) {
    redirect("/app/admin/plans");
  }
  if (user.organizationPermissions.includes("stores.manage")) {
    redirect("/app/admin/business");
  }
  redirect("/app");
}
