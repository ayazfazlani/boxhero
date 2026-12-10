import { redirect } from "next/navigation";
import {
  SaasManagement,
  type StoreManagementSection,
} from "@/components/SaasManagement";
import { currentSaasUser } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

const storeSections: StoreManagementSection[] = [
  "details",
  "locations",
  "storefront",
  "product-seo",
];

export default async function SaasStoresPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const user = await currentSaasUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("stores.manage")) redirect("/app");
  const { section } = await searchParams;
  const storeSection = storeSections.find((candidate) => candidate === section) ?? "details";
  return <SaasManagement user={user} mode="stores" storeSection={storeSection} />;
}
