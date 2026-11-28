import { redirect } from "next/navigation";

export default async function LegacySaasVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  redirect(token ? `/verify?token=${encodeURIComponent(token)}` : "/verify");
}
