import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saasQuery } from "@/lib/saas-db";
import { blogIndexPath, blogPostPath, isBlogLocale, normalizeBlogLocale } from "@/lib/blog-paths";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconEye } from "@/components/icons/PublicIcons";

export const dynamic = "force-dynamic";

interface BlogPostItem {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  featured_image: string | null;
  category_name: string | null;
  category_slug: string | null;
  locale: string;
  views_count: number;
  published_at: string | null;
}

interface BlogCategoryItem {
  id: number;
  name: string;
  slug: string;
  locale: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeBlogLocale(rawLocale);
  return {
    title: "Blog & Retail Guides — POS, Inventory & Scaling | POS for Shops",
    description:
      "Expert advice, playbooks, and comparisons on cloud POS systems, retail inventory optimization, and growing your store.",
    alternates: { canonical: blogIndexPath(locale) },
    openGraph: {
      title: "POS for Shops Retail & POS Blog",
      description: "Expert advice on retail inventory, barcode systems, and cloud POS.",
      url: blogIndexPath(locale),
    },
  };
}

export default async function LocaleBlogIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const [{ locale: rawLocale }, { category, q }] = await Promise.all([params, searchParams]);
  if (!isBlogLocale(rawLocale)) notFound();
  const locale = normalizeBlogLocale(rawLocale);

  let query = `
    SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, p.locale,
           p.views_count, p.published_at,
           c.name as category_name, c.slug as category_slug
    FROM blog_posts p
    LEFT JOIN blog_categories c ON c.id = p.blog_category_id
    WHERE p.status = 'published' AND p.locale = $1
  `;
  const queryParams: unknown[] = [locale];

  if (category) {
    queryParams.push(category);
    query += ` AND c.slug = $${queryParams.length}`;
  }

  if (q) {
    queryParams.push(`%${q}%`);
    query += ` AND (p.title ILIKE $${queryParams.length} OR p.excerpt ILIKE $${queryParams.length} OR p.body ILIKE $${queryParams.length})`;
  }

  query += ` ORDER BY p.is_featured DESC, p.views_count DESC, p.id ASC`;

  let posts: BlogPostItem[] = [];
  try {
    const res = await saasQuery<BlogPostItem>(query, queryParams);
    posts = res.rows;
  } catch (err) {
    console.error("Failed to load blog posts:", err);
  }

  let categories: BlogCategoryItem[] = [];
  try {
    const catsRes = await saasQuery<BlogCategoryItem>(
      `SELECT id, name, slug, locale FROM blog_categories
       WHERE locale = $1 OR locale IS NULL
       ORDER BY id ASC`,
      [locale]
    );
    categories = catsRes.rows;
  } catch {
    // Categories are optional for the listing UI.
  }

  const featuredPost = posts[0] ?? null;
  const remainingPosts = posts.slice(1);
  const languages = [
    { code: "en", label: "English" },
    { code: "es", label: "Español" },
    { code: "ar", label: "العربية" },
    { code: "fr", label: "Français" },
    { code: "ur", label: "اردو" },
  ] as const;

  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">Knowledge Hub</span>
            <h1>Retail Growth, Inventory & POS Insights</h1>
            <p>Practical guides, industry playbooks, and hardware comparisons for modern store owners.</p>
          </div>

          <div className="public-blog-toolbar">
            <form method="GET" action={blogIndexPath(locale)} className="public-blog-search-form">
              <input
                type="search"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search articles by keyword or topic..."
                className="public-search-input"
              />
              {category && <input type="hidden" name="category" value={category} />}
              <button type="submit" className="public-btn-primary small">Search</button>
            </form>

            <div className="public-lang-filter">
              {languages.map((language) => (
                <Link
                  key={language.code}
                  href={blogIndexPath(language.code, { category, q })}
                  className={`lang-pill ${locale === language.code ? "active" : ""}`}
                >
                  {language.label}
                </Link>
              ))}
            </div>

            {categories.length > 0 && (
              <div className="public-cat-pills">
                <Link
                  href={blogIndexPath(locale, { q })}
                  className={`cat-pill ${!category ? "active" : ""}`}
                >
                  All Categories
                </Link>
                {categories.map((entry) => (
                  <Link
                    key={entry.id}
                    href={blogIndexPath(locale, { category: entry.slug, q })}
                    className={`cat-pill ${category === entry.slug ? "active" : ""}`}
                  >
                    {entry.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {featuredPost && !q && !category && (
            <div className="public-featured-blog-card">
              {featuredPost.featured_image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="public-featured-blog-image" src={featuredPost.featured_image} alt="" />
              )}
              <div className="featured-blog-meta">
                <span className="blog-badge">Featured Guide</span>
                <span className="blog-locale-tag">{featuredPost.locale.toUpperCase()}</span>
                <span className="blog-views">
                  <IconEye size={12} /> {featuredPost.views_count} reads
                </span>
              </div>
              <h2>
                <Link href={blogPostPath(featuredPost.locale, featuredPost.slug)}>{featuredPost.title}</Link>
              </h2>
              <p>{featuredPost.excerpt?.slice(0, 240)}…</p>
              <Link href={blogPostPath(featuredPost.locale, featuredPost.slug)} className="public-btn-primary small">
                Read Full Guide →
              </Link>
            </div>
          )}

          {posts.length === 0 ? (
            <div className="public-empty-box">
              <h3>No articles found</h3>
              <p>Try adjusting your search terms or choosing another category or language.</p>
              <Link href={blogIndexPath(locale)} className="public-btn-secondary">Reset blog filters</Link>
            </div>
          ) : (
            <div className="public-blog-grid">
              {(q || category ? posts : remainingPosts).map((post) => (
                <article key={post.id} className="public-blog-card">
                  {post.featured_image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="public-blog-card-image" src={post.featured_image} alt="" />
                  )}
                  <div className="blog-card-top">
                    {post.category_name && <span className="cat-tag">{post.category_name}</span>}
                    <span className="blog-locale-tag">{post.locale.toUpperCase()}</span>
                    <span className="blog-views">
                      <IconEye size={12} /> {post.views_count}
                    </span>
                  </div>
                  <h3>
                    <Link href={blogPostPath(post.locale, post.slug)}>{post.title}</Link>
                  </h3>
                  <p>{post.excerpt?.slice(0, 140)}…</p>
                  <div className="blog-card-footer">
                    <Link href={blogPostPath(post.locale, post.slug)} className="blog-read-link">
                      Read Article →
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      <PublicFooter currentLocale={locale} />
    </div>
  );
}
