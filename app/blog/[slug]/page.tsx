import { notFound, redirect } from "next/navigation";
import { saasQuery } from "@/lib/saas-db";
import { blogPostPath, normalizeBlogLocale } from "@/lib/blog-paths";

export const dynamic = "force-dynamic";

export default async function LegacyBlogSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  try {
    const res = await saasQuery<{ locale: string; slug: string }>(
      `SELECT locale, slug FROM blog_posts
       WHERE slug = $1 AND status = 'published'
       LIMIT 1`,
      [slug]
    );
    const post = res.rows[0];
    if (!post) notFound();
    redirect(blogPostPath(normalizeBlogLocale(post.locale), post.slug));
  } catch (error) {
    // redirect() / notFound() throw special Next.js errors — rethrow them.
    if (error && typeof error === "object" && "digest" in error) throw error;
    redirect(blogPostPath("en", slug));
  }
}
