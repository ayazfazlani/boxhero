import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { currentSaasUser, loginRateLimitHash } from "@/lib/saas-auth";
import { saasQuery, withSaasTenant } from "@/lib/saas-db";
import { sendSaasEmailChangeVerificationEmail } from "@/lib/saas-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class EmailChangeRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your owner account first.");

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return fail(400, "Enter a new email address and your current password.");
    }
    const fields = body as Record<string, unknown>;
    const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
    const password = typeof fields.password === "string" ? fields.password : "";
    if (!emailPattern.test(email) || email.length > 254 || !password || password.length > 128) {
      return fail(400, "Enter a valid email address and current password.");
    }

    const account = await saasQuery<{ password: string }>(
      "SELECT password FROM users WHERE id = $1",
      [user.id]
    );
    if (!account.rowCount) return fail(401, "Sign in again before changing your email.");
    const passwordAttemptHash = loginRateLimitHash(user.email.toLowerCase());
    const blocked = await saasQuery<{ blocked_until: Date | null }>(
      `SELECT blocked_until FROM saas_login_attempts
       WHERE email_hash = $1 AND blocked_until > now()`,
      [passwordAttemptHash]
    );
    if (blocked.rowCount) return fail(429, "Too many password attempts. Try again later.");
    if (!await bcrypt.compare(password, account.rows[0].password)) {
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
        [passwordAttemptHash]
      );
      return fail(401, "The current password is incorrect.");
    }
    await saasQuery("DELETE FROM saas_login_attempts WHERE email_hash = $1", [passwordAttemptHash]);

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await withSaasTenant(user.organization.id, user.id, async () => {
      const owner = await saasQuery<{
        email: string;
        owner_user_id: string;
      }>(
        `SELECT u.email, o.owner_user_id
         FROM organizations o
         JOIN users u ON u.id = o.owner_user_id
         WHERE o.id = $1`,
        [user.organization.id]
      );
      if (!owner.rowCount || Number(owner.rows[0].owner_user_id) !== user.id) {
        throw new EmailChangeRequestError("Only the organization owner can change this sign-in email.", 403);
      }
      if (email === owner.rows[0].email.toLowerCase()) {
        throw new EmailChangeRequestError("That is already the owner account’s email address.", 400);
      }

      const existing = await saasQuery(
        "SELECT id FROM users WHERE lower(email) = $1 AND id <> $2",
        [email, user.id]
      );
      if (existing.rowCount) {
        throw new EmailChangeRequestError("That email address is already associated with an account.", 409);
      }

      const recentRequest = await saasQuery<{ requested_recently: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM saas_email_change_tokens
           WHERE user_id = $1 AND created_at > now() - interval '1 minute'
         ) AS requested_recently`,
        [user.id]
      );
      if (recentRequest.rows[0].requested_recently) {
        throw new EmailChangeRequestError("Wait a minute before requesting another verification email.", 429);
      }

      await saasQuery(
        "UPDATE saas_email_change_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
        [user.id]
      );
      await saasQuery(
        `INSERT INTO saas_email_change_tokens(user_id, pending_email, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + interval '30 minutes')`,
        [user.id, email, tokenHash]
      );
    });

    try {
      await sendSaasEmailChangeVerificationEmail(email, token);
    } catch (error) {
      await saasQuery(
        "UPDATE saas_email_change_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL",
        [tokenHash]
      );
      console.error("[saas email change] verification email delivery failed:", error);
      return fail(503, "We could not send the verification email. Check mail settings and try again.");
    }

    return NextResponse.json(
      { message: `A verification link was sent to ${email}. Your current email stays active until you confirm it.` },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof EmailChangeRequestError) return fail(error.status, error.message);
    if (error instanceof SyntaxError) return fail(400, "Enter a valid email address and current password.");
    if (error instanceof Error && "code" in error && error.code === "23505") {
      return fail(429, "A verification email was just requested. Wait a minute and try again.");
    }
    console.error("[saas email change] request failed:", error);
    return fail(500, "We could not request an email change. Please try again.");
  }
}
