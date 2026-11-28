import { redirect } from "next/navigation";

export default async function LegacySaasSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  redirect(`/app/${section}`);
}
