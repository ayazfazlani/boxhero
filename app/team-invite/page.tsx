import { TeamInvitationForm } from "@/components/TeamInvitationForm";

export const dynamic = "force-dynamic";

export default async function TeamInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <TeamInvitationForm token={token ?? ""} />;
}
