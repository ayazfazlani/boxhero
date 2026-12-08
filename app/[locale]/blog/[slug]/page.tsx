import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { saasQuery } from "@/lib/saas-db";
import { absoluteUrl, getSiteUrl } from "@/lib/site-url";
import { blogIndexPath, blogPostPath, isBlogLocale, normalizeBlogLocale } from "@/lib/blog-paths";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconEye, IconRocket } from "@/components/icons/PublicIcons";

export const dynamic = "force-dynamic";

interface PostData {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  featured_image: string | null;
  category_name: string | null;
  category_slug: string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  schema_markup: unknown;
  og_image: string | null;
  locale: string;
  views_count: number;
  published_at: string | null;
  created_at: string;
}

async function loadPost(slug: string) {
  const res = await saasQuery<PostData>(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.body, p.featured_image,
            p.meta_title, p.meta_description, p.canonical_url, p.schema_markup,
            p.og_image, p.locale, p.views_count, p.published_at, p.created_at,
            c.name as category_name, c.slug as category_slug
     FROM blog_posts p
     LEFT JOIN blog_categories c ON c.id = p.blog_category_id
     WHERE p.slug = $1 AND p.status = 'published'
     LIMIT 1`,
    [slug]
  );
  return res.rows[0] ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  if (!isBlogLocale(rawLocale)) return { title: "Article Not Found | POS for Shops" };

  try {
    const post = await loadPost(slug);
    if (!post) return { title: "Article Not Found | POS for Shops" };

    const locale = normalizeBlogLocale(post.locale);
    const path = blogPostPath(locale, slug);
    const title = post.meta_title || post.title;
    const description = post.meta_description || post.excerpt || "";
    const canonical = post.canonical_url || absoluteUrl(path);
    const image = post.og_image || post.featured_image || "/og-image.png";

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        type: "article",
        url: canonical,
        images: [{ url: image }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
    };
  } catch {
    return { title: "Blog Article | POS for Shops" };
  }
}

export default async function LocaleBlogPostPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  if (!isBlogLocale(rawLocale)) notFound();

  let post: PostData | null = null;
  try {
    post = await loadPost(slug);
    if (post) {
      void saasQuery(`UPDATE blog_posts SET views_count = views_count + 1 WHERE id = $1`, [post.id]);
    }
  } catch (err) {
    console.error("Failed to fetch blog post:", err);
  }

  if (!post) notFound();

  const postLocale = normalizeBlogLocale(post.locale);
  if (rawLocale !== postLocale) {
    redirect(blogPostPath(postLocale, post.slug));
  }

  let relatedPosts: Array<{
    id: number;
    title: string;
    slug: string;
    excerpt: string | null;
    views_count: number;
    locale: string;
  }> = [];
  try {
    const rel = await saasQuery<{
      id: number;
      title: string;
      slug: string;
      excerpt: string | null;
      views_count: number;
      locale: string;
    }>(
      `SELECT id, title, slug, excerpt, views_count, locale
       FROM blog_posts
       WHERE status = 'published' AND id != $1 AND locale = $2
       ORDER BY views_count DESC
       LIMIT 3`,
      [post.id, postLocale]
    );
    relatedPosts = rel.rows;
  } catch {
    // Related posts are optional.
  }

  const wordCount = (post.body || "").split(/\s+/).length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));
  const postUrl = absoluteUrl(blogPostPath(postLocale, post.slug));
  const siteUrl = getSiteUrl();

  const blogPostingSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.meta_description || post.excerpt,
    datePublished: post.published_at || post.created_at,
    dateModified: post.created_at,
    inLanguage: postLocale,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": postUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "POS for Shops",
      url: siteUrl,
    },
    author: {
      "@type": "Person",
      name: "POS for Shops Editorial Team",
    },
  };

  return (
    <div className="public-root-wrapper">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(post.schema_markup || blogPostingSchema) }}
      />

      <PublicNavbar />

      <main className="public-section">
        <article className="public-container max-w-4xl public-article">
          <nav className="public-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link> &gt; <Link href={blogIndexPath(postLocale)}>Blog</Link>
            {post.category_name && (
              <>
                {" "}
                &gt;{" "}
                <Link href={blogIndexPath(postLocale, { category: post.category_slug ?? undefined })}>
                  {post.category_name}
                </Link>
              </>
            )}
          </nav>

          <header className="public-article-header">
            <div className="article-meta-tags">
              {post.category_name && <span className="cat-tag">{post.category_name}</span>}
              <span className="blog-locale-tag">{postLocale.toUpperCase()}</span>
              <span className="blog-read-time">{readingTime} min read</span>
              <span className="blog-views">
                <IconEye size={12} /> {post.views_count} views
              </span>
            </div>
            <h1>{post.title}</h1>
            {post.excerpt && <p className="article-lead">{post.excerpt}</p>}
            {post.featured_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="public-article-featured-image" src={post.featured_image} alt="" />
            )}
          </header>

          <div
            className="public-article-body"
            dangerouslySetInnerHTML={{ __html: post.body || "" }}
          />

          <div className="public-article-footer">
            <div className="article-share-box">
              <strong>Share this guide:</strong>
              <div className="share-buttons">
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${post.title} - ${postUrl}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn whatsapp"
                >
                  WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(postUrl)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn twitter"
                >
                  Twitter / X
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn linkedin"
                >
                  LinkedIn
                </a>
              </div>
            </div>
          </div>

          <div className="public-inline-cta">
            <div className="cta-icon">
              <IconRocket size={28} />
            </div>
            <div>
              <h3>Run your store with modern cloud POS & inventory</h3>
              <p>
                Get started with POS for Shops&apos; free forever tier. Real-time stock, barcode billing,
                and your own public storefront.
              </p>
            </div>
            <Link href="/register" className="public-btn-primary">
              Create Free Store
            </Link>
          </div>

          {relatedPosts.length > 0 && (
            <section className="public-related-articles">
              <h2>Related Guides & Articles</h2>
              <div className="public-blog-grid">
                {relatedPosts.map((rel) => (
                  <article key={rel.id} className="public-blog-card">
                    <h3>
                      <Link href={blogPostPath(rel.locale, rel.slug)}>{rel.title}</Link>
                    </h3>
                    <p>{rel.excerpt?.slice(0, 120)}…</p>
                    <Link href={blogPostPath(rel.locale, rel.slug)} className="blog-read-link">
                      Read article →
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}
        </article>
      </main>

      <PublicFooter currentLocale={postLocale} />
    </div>
  );
}
