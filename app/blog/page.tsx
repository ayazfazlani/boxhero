import { redirect } from "next/navigation";
import { blogIndexPath } from "@/lib/blog-paths";

export default async function LegacyBlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; lang?: string; q?: string }>;
}) {
  const { category, lang, q } = await searchParams;
  redirect(blogIndexPath(lang || "en", { category, q }));
}
