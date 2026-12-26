import { redirect } from "next/navigation";
import { SaasBilling } from "@/components/SaasBilling";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string | string[] | undefined }>;
}) {
  const [user, params] = await Promise.all([currentSaasUser(), searchParams]);
  if (!user) redirect("/login");
  if (!user.organizationPermissions.includes("billing.manage")) redirect("/app/admin");

  const checkout = Array.isArray(params.checkout) ? params.checkout[0] : params.checkout;
  const checkoutStatus = checkout === "success" || checkout === "cancelled" ? checkout : undefined;
  return <SaasBilling checkoutStatus={checkoutStatus} />;
}
