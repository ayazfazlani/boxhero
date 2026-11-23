import { SaasVerifyForm } from "@/components/SaasVerifyForm";

export default async function SaasVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  return <SaasVerifyForm token={token} />;
}
