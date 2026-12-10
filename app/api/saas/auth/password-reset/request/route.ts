import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  assertSaasSessionConfiguration,
  saasEmailLookupHash,
} from "@/lib/saas-auth";
import {
  hashSaasPasswordResetToken,
  parseSaasPasswordResetEmail,
} from "@/lib/saas-password-reset";
import { saasQuery } from "@/lib/saas-db";
import { sendSaasPasswordResetEmail } from "@/lib/saas-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const genericResponse = {
  message: "If an account exists for this email, password reset instructions will be sent shortly.",
};

function response() {
  return NextResponse.json(genericResponse, {
    headers: { "cache-control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    assertSaasSessionConfiguration();
    const body: unknown = await request.json();
    const email = parseSaasPasswordResetEmail(body);
    if (!email) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }

    const emailHash = saasEmailLookupHash(email);
    const quota = await saasQuery<{ request_count: number }>(
      `INSERT INTO saas_password_reset_limits(email_hash, request_count)
       VALUES ($1, 1)
       ON CONFLICT (email_hash) DO UPDATE SET
         request_count = CASE
           WHEN saas_password_reset_limits.window_started_at < now() - interval '1 hour'
             THEN 1
           ELSE saas_password_reset_limits.request_count + 1
         END,
         window_started_at = CASE
           WHEN saas_password_reset_limits.window_started_at < now() - interval '1 hour'
             THEN now()
           ELSE saas_password_reset_limits.window_started_at
         END,
         blocked_until = CASE
           WHEN saas_password_reset_limits.window_started_at < now() - interval '1 hour'
             THEN NULL
           WHEN saas_password_reset_limits.request_count + 1 >= 5
             THEN now() + interval '1 hour'
           ELSE saas_password_reset_limits.blocked_until
         END
       RETURNING request_count`,
      [emailHash]
    );
    if (Number(quota.rows[0]?.request_count) > 5) return response();

    const user = await saasQuery<{ id: string; email: string }>(
      "SELECT id, email FROM users WHERE lower(email) = $1",
      [email]
    );
    if (user.rows[0]) {
      const token = randomBytes(32).toString("base64url");
      await saasQuery(
        `INSERT INTO saas_password_reset_tokens(user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '1 hour')
         ON CONFLICT (user_id) DO UPDATE SET
           token_hash = EXCLUDED.token_hash,
           expires_at = EXCLUDED.expires_at,
           used_at = NULL,
           created_at = now()`,
        [user.rows[0].id, hashSaasPasswordResetToken(token)]
      );
      try {
        await sendSaasPasswordResetEmail(user.rows[0].email, token);
      } catch (error) {
        const detail = error && typeof error === "object" ? error : {};
        const code = "code" in detail && typeof detail.code === "string" ? detail.code : undefined;
        const responseCode =
          "responseCode" in detail && typeof detail.responseCode === "number"
            ? detail.responseCode
            : undefined;
        console.error("[saas password reset] email delivery failed", {
          name: error instanceof Error ? error.name : typeof error,
          code,
          responseCode,
        });
      }
    }

    return response();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas password reset] request failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json(
      { error: "We could not process your request. Please try again later." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
