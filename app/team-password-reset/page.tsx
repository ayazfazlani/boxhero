import { TeamPasswordResetForm } from "@/components/TeamPasswordResetForm";

export const dynamic = "force-dynamic";

export default async function TeamPasswordResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <TeamPasswordResetForm token={token ?? ""} />;
}
