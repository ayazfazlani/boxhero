import { NextRequest, NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";
import { withSaasPlatformAdmin } from "@/lib/saas-platform-admin";
import { saasQuery } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function text(value: unknown, max = 10_000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function optionalText(value: unknown, max = 10_000): string | null {
  const next = text(value, max);
  return next || null;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

function isMissingBlogTable(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error.code === "42P01" || error.code === "42703")
  );
}

async function requireAdmin() {
  const user = await currentSaasUser();
  if (!user) return { error: fail(401, "Sign in to your verified business account.") };
  if (!user.isPlatformAdmin) {
    return { error: fail(403, "Super Admin access is not enabled for this account.") };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;
  const user = auth.user!;

  try {
    const data = await withSaasPlatformAdmin(user.id, async () => {
      const [posts, categories] = await Promise.all([
        saasQuery(
          `SELECT p.id, p.locale, p.title, p.slug, p.excerpt, p.body, p.featured_image,
                  p.blog_category_id, p.meta_title, p.meta_description, p.canonical_url,
                  p.og_image, p.status, p.is_featured, p.views_count, p.published_at,
                  p.created_at, p.updated_at,
                  c.name AS category_name
           FROM blog_posts p
           LEFT JOIN blog_categories c ON c.id = p.blog_category_id
           ORDER BY COALESCE(p.published_at, p.created_at) DESC, p.id DESC`
        ),
        saasQuery(
          `SELECT id, locale, name, slug, description
           FROM blog_categories
           ORDER BY name ASC`
        ),
      ]);
      return { posts: posts.rows, categories: categories.rows };
    });
    return NextResponse.json(data, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (isMissingBlogTable(error)) {
      return fail(503, "Blog tables are missing. Run database migrations (0010_blog_posts).");
    }
    console.error("[super-admin blogs GET]", error);
    return fail(500, "Could not load blogs.");
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;
  const user = auth.user!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Invalid JSON body.");
  }
  if (!isRecord(body)) return fail(400, "Invalid request body.");

  const action = text(body.action, 40) || "blog.create";

  try {
    if (action === "blog.delete") {
      const id = positiveId(body.id);
      if (!id) return fail(400, "A valid blog id is required.");
      await withSaasPlatformAdmin(user.id, async () => {
        await saasQuery(`DELETE FROM blog_posts WHERE id = $1`, [id]);
      });
      return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    }

    const title = text(body.title, 255);
    if (!title) return fail(400, "Title is required.");

    const requestedSlug = text(body.slug, 180);
    const slug = slugify(requestedSlug || title);
    if (!slug) return fail(400, "A valid slug is required.");

    const locale = text(body.locale, 10) || "en";
    const excerpt = optionalText(body.excerpt, 2000);
    const content = optionalText(body.body, 200_000);
    const featuredImage = optionalText(body.featured_image, 2000);
    const ogImage = optionalText(body.og_image, 2000) || featuredImage;
    const metaTitle = optionalText(body.meta_title, 255);
    const metaDescription = optionalText(body.meta_description, 500);
    const canonicalUrl = optionalText(body.canonical_url, 500);
    const status = text(body.status, 20) === "published" ? "published" : "draft";
    const isFeatured = body.is_featured === true;
    const categoryId = positiveId(body.blog_category_id);

    const result = await withSaasPlatformAdmin(user.id, async () => {
      if (action === "blog.update") {
        const id = positiveId(body.id);
        if (!id) throw Object.assign(new Error("A valid blog id is required."), { status: 400 });

        const existing = await saasQuery<{ status: string; published_at: string | null }>(
          `SELECT status, published_at FROM blog_posts WHERE id = $1`,
          [id]
        );
        const current = existing.rows[0];
        if (!current) throw Object.assign(new Error("Blog post not found."), { status: 404 });

        const publishedAt =
          status === "published"
            ? current.published_at || new Date().toISOString()
            : null;

        const updated = await saasQuery(
          `UPDATE blog_posts SET
             locale = $2,
             title = $3,
             slug = $4,
             excerpt = $5,
             body = $6,
             featured_image = $7,
             blog_category_id = $8,
             meta_title = $9,
             meta_description = $10,
             canonical_url = $11,
             og_image = $12,
             status = $13,
             is_featured = $14,
             published_at = $15,
             updated_at = now()
           WHERE id = $1
           RETURNING id, slug, status, featured_image, updated_at`,
          [
            id,
            locale,
            title,
            slug,
            excerpt,
            content,
            featuredImage,
            categoryId,
            metaTitle,
            metaDescription,
            canonicalUrl,
            ogImage,
            status,
            isFeatured,
            publishedAt,
          ]
        );
        return updated.rows[0];
      }

      const publishedAt = status === "published" ? new Date().toISOString() : null;
      const created = await saasQuery(
        `INSERT INTO blog_posts (
           locale, title, slug, excerpt, body, featured_image, blog_category_id,
           meta_title, meta_description, canonical_url, og_image, status, is_featured, published_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         RETURNING id, slug, status, featured_image, created_at`,
        [
          locale,
          title,
          slug,
          excerpt,
          content,
          featuredImage,
          categoryId,
          metaTitle,
          metaDescription,
          canonicalUrl,
          ogImage,
          status,
          isFeatured,
          publishedAt,
        ]
      );
      return created.rows[0];
    });

    return NextResponse.json({ ok: true, post: result }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (isMissingBlogTable(error)) {
      return fail(503, "Blog tables are missing. Run database migrations (0010_blog_posts).");
    }
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return fail(409, "A blog post with this slug already exists.");
    }
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      typeof (error as { status: unknown }).status === "number"
    ) {
      const statusError = error as { status: number; message?: unknown };
      const message =
        typeof statusError.message === "string" ? statusError.message : "Request failed.";
      return fail(statusError.status, message);
    }
    console.error("[super-admin blogs POST]", error);
    return fail(500, error instanceof Error ? error.message : "Could not save blog post.");
  }
}
