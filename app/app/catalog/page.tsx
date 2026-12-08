import { redirect } from "next/navigation";
import { SaasCatalog } from "@/components/SaasCatalog";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export default async function SaasCatalogPage() {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  return <SaasCatalog user={user} />;
}
