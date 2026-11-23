import { currentUser } from "@/lib/auth";
import { WorkspacePage } from "@/components/WorkspacePage";

export default async function Page({ params }: { params: Promise<{ section: string[] }> }) {
  const [{ section }, user] = await Promise.all([params, currentUser()]);
  if (!user) return null;
  return <WorkspacePage path={section} user={user} />;
}
