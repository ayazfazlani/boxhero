import { redirect } from "next/navigation";
import { SaasOrders } from "@/components/SaasOrders";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  return <SaasOrders user={user} />;
}
