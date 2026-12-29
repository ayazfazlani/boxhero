import { SaasEmailChangeConfirmation } from "@/components/SaasEmailChangeConfirmation";

export default async function ConfirmEmailChangePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  return <SaasEmailChangeConfirmation token={token} />;
}
