"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";

type BlogCategory = {
  id: number | string;
  locale: string;
  name: string;
  slug: string;
  description: string | null;
};

type BlogPost = {
  id: number | string;
  locale: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  featured_image: string | null;
  blog_category_id: number | string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  og_image: string | null;
  status: "draft" | "published" | string;
  is_featured: boolean;
  views_count: number | string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  category_name: string | null;
};

type BlogForm = {
  id: string;
  locale: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  featured_image: string;
  og_image: string;
  blog_category_id: string;
  meta_title: string;
  meta_description: string;
  canonical_url: string;
  status: "draft" | "published";
  is_featured: boolean;
};

const emptyForm = (): BlogForm => ({
  id: "",
  locale: "en",
  title: "",
  slug: "",
  excerpt: "",
  body: "",
  featured_image: "",
  og_image: "",
  blog_category_id: "",
  meta_title: "",
  meta_description: "",
  canonical_url: "",
  status: "draft",
  is_featured: false,
});

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

function displayDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function SaasBlogAdmin() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<BlogForm>(emptyForm());
  const [slugTouched, setSlugTouched] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/saas/super-admin/blogs", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load blogs.");
      setPosts(result.posts || []);
      setCategories(result.categories || []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load blogs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startCreate() {
    setForm(emptyForm());
    setSlugTouched(false);
    setNotice("");
    setError("");
  }

  function startEdit(post: BlogPost) {
    setForm({
      id: String(post.id),
      locale: post.locale || "en",
      title: post.title || "",
      slug: post.slug || "",
      excerpt: post.excerpt || "",
      body: post.body || "",
      featured_image: post.featured_image || "",
      og_image: post.og_image || "",
      blog_category_id: post.blog_category_id ? String(post.blog_category_id) : "",
      meta_title: post.meta_title || "",
      meta_description: post.meta_description || "",
      canonical_url: post.canonical_url || "",
      status: post.status === "published" ? "published" : "draft",
      is_featured: Boolean(post.is_featured),
    });
    setSlugTouched(true);
    setNotice("");
    setError("");
  }

  async function uploadImage(file: File, field: "featured_image" | "og_image") {
    setUploading(true);
    setError("");
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("folder", "pos-for-shops/blogs");
      const response = await fetch("/api/saas/super-admin/upload", {
        method: "POST",
        body: data,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Image upload failed.");
      setForm((current) => ({
        ...current,
        [field]: result.url,
        ...(field === "featured_image" && !current.og_image ? { og_image: result.url } : {}),
      }));
      setNotice("Image uploaded to Cloudinary.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/super-admin/blogs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: form.id ? "blog.update" : "blog.create",
          id: form.id || undefined,
          locale: form.locale,
          title: form.title,
          slug: form.slug || slugify(form.title),
          excerpt: form.excerpt,
          body: form.body,
          featured_image: form.featured_image,
          og_image: form.og_image || form.featured_image,
          blog_category_id: form.blog_category_id || null,
          meta_title: form.meta_title,
          meta_description: form.meta_description,
          canonical_url: form.canonical_url,
          status: form.status,
          is_featured: form.is_featured,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save blog post.");
      setNotice(form.id ? "Blog post updated." : "Blog post created.");
      await load();
      if (!form.id && result.post?.id) {
        setForm((current) => ({ ...current, id: String(result.post.id), slug: result.post.slug || current.slug }));
        setSlugTouched(true);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save blog post.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(post: BlogPost) {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/super-admin/blogs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "blog.delete", id: post.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete blog post.");
      if (form.id === String(post.id)) startCreate();
      setNotice("Blog post deleted.");
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not delete blog post.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="saas-super-admin-tenants">
      <div className="saas-card saas-admin-tenant-list">
        <div className="saas-panel-heading">
          <strong>Blog posts</strong>
          <button type="button" className="text-button" onClick={startCreate}>+ New post</button>
        </div>
        {loading ? (
          <PageContentSkeleton compact />
        ) : (
          <div className="saas-admin-tenant-scroll">
            {posts.map((post) => (
              <button
                type="button"
                key={post.id}
                className={`saas-admin-tenant-row${String(post.id) === form.id ? " selected" : ""}`}
                onClick={() => startEdit(post)}
              >
                {post.featured_image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="saas-catalog-product-mark saas-catalog-product-image" src={post.featured_image} alt="" />
                ) : (
                  <span className="saas-catalog-product-mark">{post.title.slice(0, 1).toUpperCase()}</span>
                )}
                <span className="saas-admin-tenant-copy">
                  <strong>{post.title}</strong>
                  <small>/{post.slug} · {displayDate(post.updated_at)}</small>
                </span>
                <span className={`saas-admin-status ${post.status === "published" ? "active" : "suspended"}`}>
                  {post.status}
                </span>
              </button>
            ))}
            {!posts.length && (
              <div className="saas-empty-state">
                <strong>No blog posts yet</strong>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="saas-admin-tenant-details">
        <section className="saas-card">
          <div className="saas-section-heading">
            <div>
              <span className="muted">{form.id ? "EDIT POST" : "NEW POST"}</span>
              <h2>{form.id ? form.title || "Untitled" : "Create blog post"}</h2>
            </div>
            {form.id && (
              <Link className="button" href={`/${form.locale || "en"}/blog/${form.slug}`} target="_blank">
                View public page
              </Link>
            )}
          </div>

          {error && <div className="notice error" role="alert">{error}</div>}
          {notice && <div className="notice success" role="status">{notice}</div>}

          <form className="saas-admin-form" onSubmit={(event) => void save(event)}>
            <label>
              Title
              <input
                required
                maxLength={255}
                value={form.title}
                onChange={(event) => {
                  const title = event.target.value;
                  setForm((current) => ({
                    ...current,
                    title,
                    slug: slugTouched ? current.slug : slugify(title),
                  }));
                }}
              />
            </label>
            <label>
              Slug
              <input
                required
                maxLength={180}
                value={form.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  setForm((current) => ({ ...current, slug: slugify(event.target.value) }));
                }}
              />
            </label>
            <div className="saas-admin-permissions-grid">
              <label>
                Locale
                <select
                  value={form.locale}
                  onChange={(event) => setForm((current) => ({ ...current, locale: event.target.value }))}
                >
                  <option value="en">English</option>
                  <option value="ur">Urdu</option>
                  <option value="ar">Arabic</option>
                </select>
              </label>
              <label>
                Status
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      status: event.target.value === "published" ? "published" : "draft",
                    }))
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </label>
              <label>
                Category
                <select
                  value={form.blog_category_id}
                  onChange={(event) => setForm((current) => ({ ...current, blog_category_id: event.target.value }))}
                >
                  <option value="">Uncategorized</option>
                  {categories.map((category) => (
                    <option key={category.id} value={String(category.id)}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="saas-admin-checkbox">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(event) => setForm((current) => ({ ...current, is_featured: event.target.checked }))}
                />
                Featured on landing page
              </label>
            </div>

            <label>
              Excerpt
              <textarea
                rows={3}
                value={form.excerpt}
                onChange={(event) => setForm((current) => ({ ...current, excerpt: event.target.value }))}
              />
            </label>
            <label>
              Body (HTML supported)
              <textarea
                rows={12}
                value={form.body}
                onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
              />
            </label>

            <div className="saas-section-heading">
              <div>
                <span className="muted">IMAGES</span>
                <h2>Featured & Open Graph</h2>
              </div>
            </div>
            <label>
              Featured image URL
              <input
                value={form.featured_image}
                onChange={(event) => setForm((current) => ({ ...current, featured_image: event.target.value }))}
                placeholder="https://res.cloudinary.com/..."
              />
            </label>
            <label>
              Upload featured image to Cloudinary
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                disabled={uploading || busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadImage(file, "featured_image");
                  event.target.value = "";
                }}
              />
            </label>
            {form.featured_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.featured_image}
                alt="Featured preview"
                style={{ maxWidth: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 8 }}
              />
            )}
            <label>
              OG image URL
              <input
                value={form.og_image}
                onChange={(event) => setForm((current) => ({ ...current, og_image: event.target.value }))}
                placeholder="Defaults to featured image"
              />
            </label>
            <label>
              Upload OG image to Cloudinary
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                disabled={uploading || busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadImage(file, "og_image");
                  event.target.value = "";
                }}
              />
            </label>

            <div className="saas-section-heading">
              <div>
                <span className="muted">SEO</span>
                <h2>Search metadata</h2>
              </div>
            </div>
            <label>
              Meta title
              <input
                maxLength={255}
                value={form.meta_title}
                onChange={(event) => setForm((current) => ({ ...current, meta_title: event.target.value }))}
              />
            </label>
            <label>
              Meta description
              <textarea
                rows={3}
                value={form.meta_description}
                onChange={(event) => setForm((current) => ({ ...current, meta_description: event.target.value }))}
              />
            </label>
            <label>
              Canonical URL
              <input
                value={form.canonical_url}
                onChange={(event) => setForm((current) => ({ ...current, canonical_url: event.target.value }))}
                placeholder="Leave blank to use /{locale}/blog/slug"
              />
            </label>

            <div className="saas-admin-actions">
              <button className="button primary" type="submit" disabled={busy || uploading}>
                {busy ? "Saving…" : form.id ? "Update post" : "Create post"}
              </button>
              {form.id && (
                <button
                  className="button"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const current = posts.find((post) => String(post.id) === form.id);
                    if (current) void remove(current);
                  }}
                >
                  Delete
                </button>
              )}
              <button className="button" type="button" disabled={busy} onClick={startCreate}>
                Clear
              </button>
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
