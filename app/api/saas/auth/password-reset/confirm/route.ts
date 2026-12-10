import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { clearSaasSession } from "@/lib/saas-auth";
import {
  hashSaasPasswordResetToken,
  parseSaasPasswordResetSubmission,
} from "@/lib/saas-password-reset";
import { saasQuery, saasTransaction } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class InvalidPasswordResetError extends Error {
  constructor() {
    super("This password reset link is invalid, expired, or already used.");
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const submission = parseSaasPasswordResetSubmission(body);
    if (!submission) {
      return NextResponse.json(
        { error: "Enter a valid reset link and matching password of at least 8 characters." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }

    await saasTransaction(async () => {
      const reset = await saasQuery<{ user_id: string }>(
        `SELECT user_id
         FROM saas_password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [hashSaasPasswordResetToken(submission.token)]
      );
      if (!reset.rowCount) throw new InvalidPasswordResetError();

      const userId = reset.rows[0].user_id;
      const passwordHash = await bcrypt.hash(submission.password, 12);
      await saasQuery(
        `UPDATE users
         SET password = $2, session_version = session_version + 1, updated_at = now()
         WHERE id = $1`,
        [userId, passwordHash]
      );
      await saasQuery(
        "UPDATE saas_password_reset_tokens SET used_at = now() WHERE user_id = $1",
        [userId]
      );
      await saasQuery(
        "UPDATE saas_team_password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
        [userId]
      );
    });

    await clearSaasSession();
    return NextResponse.json(
      { message: "Password updated. You can now sign in with your new password." },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof InvalidPasswordResetError) {
      return NextResponse.json(
        { error: error.message },
        { status: 422, headers: { "cache-control": "no-store" } }
      );
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Enter valid password reset details." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas password reset] confirmation failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json(
      { error: "We could not update your password. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}
