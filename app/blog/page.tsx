import type { Metadata } from "next";
import Link from "next/link";
import { saasQuery } from "@/lib/saas-db";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconEye } from "@/components/icons/PublicIcons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Blog & Retail Guides — POS, Inventory & Scaling | POS for Shops",
  description: "Expert advice, playbooks, and comparisons on cloud POS systems, retail inventory optimization, and growing your store.",
  openGraph: {
    title: "POS for Shops Retail & POS Blog",
    description: "Expert advice on retail inventory, barcode systems, and cloud POS.",
  },
};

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

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; lang?: string; q?: string }>;
}) {
  const { category, lang, q } = await searchParams;

  let query = `
    SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, p.locale,
           p.views_count, p.published_at,
           c.name as category_name, c.slug as category_slug
    FROM blog_posts p
    LEFT JOIN blog_categories c ON c.id = p.blog_category_id
    WHERE p.status = 'published'
  `;
  const params: any[] = [];

  if (category) {
    params.push(category);
    query += ` AND c.slug = $${params.length}`;
  }

  if (lang) {
    params.push(lang);
    query += ` AND p.locale = $${params.length}`;
  }

  if (q) {
    params.push(`%${q}%`);
    query += ` AND (p.title ILIKE $${params.length} OR p.excerpt ILIKE $${params.length} OR p.body ILIKE $${params.length})`;
  }

  query += ` ORDER BY p.is_featured DESC, p.views_count DESC, p.id ASC`;

  let posts: BlogPostItem[] = [];
  try {
    const res = await saasQuery<BlogPostItem>(query, params);
    posts = res.rows;
  } catch (err) {
    console.error("Failed to load blog posts:", err);
  }

  let categories: BlogCategoryItem[] = [];
  try {
    const catsRes = await saasQuery<BlogCategoryItem>(`
      SELECT id, name, slug, locale FROM blog_categories ORDER BY id ASC
    `);
    categories = catsRes.rows;
  } catch {}

  const featuredPost = posts[0] ?? null;
  const remainingPosts = posts.slice(1);

  const languages = [
    { code: "all", label: "All Languages" },
    { code: "en", label: "English" },
    { code: "es", label: "Español" },
    { code: "ar", label: "العربية" },
    { code: "fr", label: "Français" },
    { code: "ur", label: "اردو" },
  ];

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

          {/* Search & Filter Toolbar */}
          <div className="public-blog-toolbar">
            <form method="GET" action="/blog" className="public-blog-search-form">
              <input
                type="search"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search articles by keyword or topic..."
                className="public-search-input"
              />
              {category && <input type="hidden" name="category" value={category} />}
              {lang && <input type="hidden" name="lang" value={lang} />}
              <button type="submit" className="public-btn-primary small">Search</button>
            </form>

            {/* Language filter pills */}
            <div className="public-lang-filter">
              {languages.map((l) => {
                const isActive = (!lang && l.code === "all") || lang === l.code;
                return (
                  <Link
                    key={l.code}
                    href={`/blog?${l.code === "all" ? "" : `lang=${l.code}`}${category ? `&category=${category}` : ""}${q ? `&q=${q}` : ""}`}
                    className={`lang-pill ${isActive ? "active" : ""}`}
                  >
                    {l.label}
                  </Link>
                );
              })}
            </div>

            {/* Category filter pills */}
            {categories.length > 0 && (
              <div className="public-cat-pills">
                <Link
                  href={`/blog${lang ? `?lang=${lang}` : ""}${q ? `&q=${q}` : ""}`}
                  className={`cat-pill ${!category ? "active" : ""}`}
                >
                  All Categories
                </Link>
                {categories.map((c) => (
                  <Link
                    key={c.id}
                    href={`/blog?category=${c.slug}${lang ? `&lang=${lang}` : ""}${q ? `&q=${q}` : ""}`}
                    className={`cat-pill ${category === c.slug ? "active" : ""}`}
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Featured Post Card */}
          {featuredPost && !q && !category && (
            <div className="public-featured-blog-card">
              <div className="featured-blog-meta">
                <span className="blog-badge">Featured Guide</span>
                <span className="blog-locale-tag">{featuredPost.locale.toUpperCase()}</span>
                <span className="blog-views">
                  <IconEye size={12} /> {featuredPost.views_count} reads
                </span>
              </div>
              <h2>
                <Link href={`/blog/${featuredPost.slug}`}>{featuredPost.title}</Link>
              </h2>
              <p>{featuredPost.excerpt?.slice(0, 240)}…</p>
              <Link href={`/blog/${featuredPost.slug}`} className="public-btn-primary small">
                Read Full Guide →
              </Link>
            </div>
          )}

          {/* Remaining Posts Grid */}
          {posts.length === 0 ? (
            <div className="public-empty-box">
              <h3>No articles found</h3>
              <p>Try adjusting your search terms or choosing another category or language filter.</p>
              <Link href="/blog" className="public-btn-secondary">Reset blog filters</Link>
            </div>
          ) : (
            <div className="public-blog-grid">
              {(q || category ? posts : remainingPosts).map((post) => (
                <article key={post.id} className="public-blog-card">
                  <div className="blog-card-top">
                    {post.category_name && <span className="cat-tag">{post.category_name}</span>}
                    <span className="blog-locale-tag">{post.locale.toUpperCase()}</span>
                    <span className="blog-views">
                      <IconEye size={12} /> {post.views_count}
                    </span>
                  </div>
                  <h3>
                    <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                  </h3>
                  <p>{post.excerpt?.slice(0, 140)}…</p>
                  <div className="blog-card-footer">
                    <Link href={`/blog/${post.slug}`} className="blog-read-link">
                      Read Article →
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}
