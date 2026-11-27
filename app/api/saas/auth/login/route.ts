import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import {
  assertSaasSessionConfiguration,
  createSaasSession,
  loginRateLimitHash,
} from "@/lib/saas-auth";
import { isSaasPlatformAdmin } from "@/lib/saas-platform-admin";
import { saasQuery, withSaasUser } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const invalidCredentials = () =>
  NextResponse.json(
    { error: "The email or password is incorrect, or the account has not been verified." },
    { status: 401, headers: { "cache-control": "no-store" } }
  );
const dummyPasswordHash = bcrypt.hash("unmatched-login-password", 12);

export async function POST(request: Request) {
  try {
    assertSaasSessionConfiguration();
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Enter your email and password." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    const fields = body as Record<string, unknown>;
    const email =
      typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
    const password =
      typeof fields.password === "string" ? fields.password : "";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 1 ||
      password.length > 128
    ) {
      return invalidCredentials();
    }

    const emailHash = loginRateLimitHash(email);
    const rateLimit = await saasQuery<{ blocked_until: Date | null }>(
      `SELECT blocked_until FROM saas_login_attempts
       WHERE email_hash = $1 AND blocked_until > now()`,
      [emailHash]
    );
    if (rateLimit.rowCount) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Try again later." },
        { status: 429, headers: { "cache-control": "no-store" } }
      );
    }

    const result = await saasQuery<{
      id: string;
      password: string;
      email_verified_at: Date | null;
      is_platform_admin: boolean;
    }>(
      `SELECT id, password, email_verified_at,
              EXISTS (SELECT 1 FROM platform_admins WHERE user_id = users.id) AS is_platform_admin
       FROM users WHERE lower(email) = $1`,
      [email]
    );
    const user = result.rows[0];
    const matches = await bcrypt.compare(
      password,
      user?.password ?? (await dummyPasswordHash)
    );
    if (!user || !matches || !user.email_verified_at) {
      await saasQuery(
        `INSERT INTO saas_login_attempts(email_hash, attempts, window_started_at)
         VALUES ($1, 1, now())
         ON CONFLICT (email_hash) DO UPDATE SET
           attempts = CASE
             WHEN saas_login_attempts.window_started_at < now() - interval '15 minutes'
               THEN 1
             ELSE saas_login_attempts.attempts + 1
           END,
           window_started_at = CASE
             WHEN saas_login_attempts.window_started_at < now() - interval '15 minutes'
               THEN now()
             ELSE saas_login_attempts.window_started_at
           END,
           blocked_until = CASE
             WHEN saas_login_attempts.window_started_at < now() - interval '15 minutes'
               THEN NULL
             WHEN saas_login_attempts.attempts + 1 >= 10
               THEN now() + interval '15 minutes'
             ELSE saas_login_attempts.blocked_until
           END`,
        [emailHash]
      );
      return invalidCredentials();
    }

    const organizations = await withSaasUser(Number(user.id), () =>
      saasQuery<{ id: string; slug: string }>(
        `SELECT o.id, o.slug
         FROM organization_memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1 AND m.status = 'active'
         ORDER BY m.created_at, m.organization_id`,
        [Number(user.id)]
      )
    );
    const organization = organizations.rows[0];
    if (!organization) return invalidCredentials();

    await saasQuery("DELETE FROM saas_login_attempts WHERE email_hash = $1", [
      emailHash,
    ]);
    await createSaasSession(Number(user.id), Number(organization.id));
    return NextResponse.json(
      {
        message: "Signed in.",
        isPlatformAdmin: isSaasPlatformAdmin(
          email,
          Boolean(user.email_verified_at),
          user.is_platform_admin
        ),
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Enter your email and password." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas auth login] request failed:", error);
    return NextResponse.json(
      { error: "We could not sign you in. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}
