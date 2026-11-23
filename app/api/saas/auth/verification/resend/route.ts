import { NextResponse } from "next/server";
import {
  assertSaasSessionConfiguration,
  saasEmailLookupHash,
} from "@/lib/saas-auth";
import {
  issueSaasEmailVerification,
} from "@/lib/saas-onboarding";
import { saasQuery } from "@/lib/saas-db";
import { sendSaasVerificationEmail } from "@/lib/saas-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSaasSessionConfiguration();
    const body: unknown = await request.json();
    const email =
      body && typeof body === "object" && !Array.isArray(body) &&
      "email" in body && typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    const emailHash = saasEmailLookupHash(email);
    const limit = await saasQuery<{ blocked_until: Date | null }>(
      `SELECT blocked_until FROM saas_verification_resend_limits
       WHERE email_hash = $1 AND blocked_until > now()`,
      [emailHash]
    );
    if (limit.rowCount) {
      return NextResponse.json(
        { message: "If the account needs verification, a link has been sent." },
        { headers: { "cache-control": "no-store" } }
      );
    }

    const quota = await saasQuery<{ sent_count: number }>(
      `INSERT INTO saas_verification_resend_limits(email_hash, sent_count)
       VALUES ($1, 1)
       ON CONFLICT (email_hash) DO UPDATE SET
         sent_count = CASE
           WHEN saas_verification_resend_limits.window_started_at < now() - interval '1 hour'
             THEN 1
           ELSE saas_verification_resend_limits.sent_count + 1
         END,
         window_started_at = CASE
           WHEN saas_verification_resend_limits.window_started_at < now() - interval '1 hour'
             THEN now()
           ELSE saas_verification_resend_limits.window_started_at
         END,
         blocked_until = CASE
           WHEN saas_verification_resend_limits.window_started_at < now() - interval '1 hour'
             THEN NULL
           WHEN saas_verification_resend_limits.sent_count + 1 >= 5
             THEN now() + interval '1 hour'
           ELSE saas_verification_resend_limits.blocked_until
         END
       RETURNING sent_count`,
      [emailHash]
    );
    if (Number(quota.rows[0]?.sent_count) > 5) {
      return NextResponse.json(
        { message: "If the account needs verification, a link has been sent." },
        { headers: { "cache-control": "no-store" } }
      );
    }

    const user = await saasQuery<{ id: string; email_verified_at: Date | null }>(
      "SELECT id, email_verified_at FROM users WHERE lower(email) = $1",
      [email]
    );
    if (user.rows[0] && !user.rows[0].email_verified_at) {
      const token = await issueSaasEmailVerification(email);
      if (token) await sendSaasVerificationEmail(email, token);
    }
    return NextResponse.json(
      { message: "If the account needs verification, a link has been sent." },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas auth verification resend] request failed:", error);
    return NextResponse.json(
      { error: "We could not send the verification email. Please try again later." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
