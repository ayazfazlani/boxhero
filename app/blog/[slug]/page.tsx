import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { saasQuery } from "@/lib/saas-db";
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
  schema_markup: any;
  og_image: string | null;
  locale: string;
  views_count: number;
  published_at: string | null;
  created_at: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await saasQuery<PostData>(
      `SELECT title, excerpt, meta_title, meta_description, canonical_url, og_image, featured_image
       FROM blog_posts WHERE slug = $1 LIMIT 1`,
      [slug]
    );
    const post = res.rows[0];
    if (!post) return { title: "Article Not Found | Stockify" };

    const title = post.meta_title || post.title;
    const description = post.meta_description || post.excerpt || "";
    const canonical = post.canonical_url || `https://stockify.jamitrading.com/blog/${slug}`;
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
    return { title: "Blog Article | Stockify" };
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let post: PostData | null = null;
  try {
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
    post = res.rows[0] ?? null;

    if (post) {
      // Increment views count asynchronously
      void saasQuery(`UPDATE blog_posts SET views_count = views_count + 1 WHERE id = $1`, [post.id]);
    }
  } catch (err) {
    console.error("Failed to fetch blog post:", err);
  }

  if (!post) notFound();

  // Related posts
  let relatedPosts: Array<{ id: number; title: string; slug: string; excerpt: string | null; views_count: number }> = [];
  try {
    const rel = await saasQuery<{ id: number; title: string; slug: string; excerpt: string | null; views_count: number }>(
      `SELECT id, title, slug, excerpt, views_count
       FROM blog_posts
       WHERE status = 'published' AND id != $1
       ORDER BY views_count DESC
       LIMIT 3`,
      [post.id]
    );
    relatedPosts = rel.rows;
  } catch {}

  const wordCount = (post.body || "").split(/\s+/).length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));

  // Structured Data Schema
  const blogPostingSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title,
    "description": post.meta_description || post.excerpt,
    "datePublished": post.published_at || post.created_at,
    "dateModified": post.created_at,
    "inLanguage": post.locale,
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `https://stockify.jamitrading.com/blog/${post.slug}`,
    },
    "publisher": {
      "@type": "Organization",
      "name": "Stockify",
      "url": "https://stockify.jamitrading.com",
    },
    "author": {
      "@type": "Person",
      "name": "Stockify Editorial Team",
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
          {/* Breadcrumb */}
          <nav className="public-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link> &gt; <Link href="/blog">Blog</Link>
            {post.category_name && (
              <> &gt; <Link href={`/blog?category=${post.category_slug}`}>{post.category_name}</Link></>
            )}
          </nav>

          {/* Article Header */}
          <header className="public-article-header">
            <div className="article-meta-tags">
              {post.category_name && <span className="cat-tag">{post.category_name}</span>}
              <span className="blog-locale-tag">{post.locale.toUpperCase()}</span>
              <span className="blog-read-time">{readingTime} min read</span>
              <span className="blog-views">
                <IconEye size={12} /> {post.views_count} views
              </span>
            </div>
            <h1>{post.title}</h1>
            {post.excerpt && <p className="article-lead">{post.excerpt}</p>}
          </header>

          {/* Article Body */}
          <div
            className="public-article-body"
            dangerouslySetInnerHTML={{ __html: post.body || "" }}
          />

          {/* Share & CTAs */}
          <div className="public-article-footer">
            <div className="article-share-box">
              <strong>Share this guide:</strong>
              <div className="share-buttons">
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${post.title} - https://stockify.jamitrading.com/blog/${post.slug}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn whatsapp"
                >
                  WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(`https://stockify.jamitrading.com/blog/${post.slug}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn twitter"
                >
                  Twitter / X
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`https://stockify.jamitrading.com/blog/${post.slug}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="share-btn linkedin"
                >
                  LinkedIn
                </a>
              </div>
            </div>
          </div>

          {/* Inline CTA Box */}
          <div className="public-inline-cta">
            <div className="cta-icon">
              <IconRocket size={28} />
            </div>
            <div>
              <h3>Run your store with modern cloud POS & inventory</h3>
              <p>Get started with POS for Shops&apos; free forever tier. Real-time stock, barcode billing, and your own public storefront.</p>
            </div>
            <Link href="/saas/register" className="public-btn-primary">
              Create Free Store
            </Link>
          </div>

          {/* Related Articles */}
          {relatedPosts.length > 0 && (
            <section className="public-related-articles">
              <h2>Related Guides & Articles</h2>
              <div className="public-blog-grid">
                {relatedPosts.map((rel) => (
                  <article key={rel.id} className="public-blog-card">
                    <h3>
                      <Link href={`/blog/${rel.slug}`}>{rel.title}</Link>
                    </h3>
                    <p>{rel.excerpt?.slice(0, 120)}…</p>
                    <Link href={`/blog/${rel.slug}`} className="blog-read-link">
                      Read article →
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}
        </article>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}
