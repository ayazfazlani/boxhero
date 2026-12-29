import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { saasDatabaseErrorCodes } from "@/lib/saas-errors";
import { saasQuery, saasTransaction } from "@/lib/saas-db";
import { sendSaasEmailChangeNotification } from "@/lib/saas-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class InvalidEmailChangeTokenError extends Error {}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const token = body && typeof body === "object" && !Array.isArray(body) &&
      "token" in body && typeof body.token === "string" ? body.token : "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return fail(400, "This email change link is invalid.");
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const changed = await saasTransaction(async () => {
      const result = await saasQuery<{
        user_id: string;
        pending_email: string;
        current_email: string;
      }>(
        `SELECT token.user_id, token.pending_email, account.email AS current_email
         FROM saas_email_change_tokens token
         JOIN users account ON account.id = token.user_id
         WHERE token.token_hash = $1 AND token.used_at IS NULL AND token.expires_at > now()
         FOR UPDATE OF token`,
        [tokenHash]
      );
      if (!result.rowCount) throw new InvalidEmailChangeTokenError();

      const { user_id: userId, pending_email: newEmail, current_email: oldEmail } = result.rows[0];
      const updated = await saasQuery(
        `UPDATE users
         SET email = $2, email_verified_at = now(),
             session_version = session_version + 1, updated_at = now()
         WHERE id = $1`,
        [userId, newEmail]
      );
      if (updated.rowCount !== 1) throw new InvalidEmailChangeTokenError();

      await saasQuery(
        "UPDATE saas_email_change_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
        [userId]
      );
      return { oldEmail, newEmail };
    });

    let warning = "";
    try {
      await sendSaasEmailChangeNotification(changed.oldEmail, changed.newEmail);
    } catch (error) {
      console.error("[saas email change] old address notification failed:", error);
      warning = " We could not send a security notice to your previous email address.";
    }

    return NextResponse.json(
      { message: "Owner sign-in email updated and verified. Sign in again with the new address.", warning },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof InvalidEmailChangeTokenError) {
      return fail(422, "This email change link is invalid, expired, or already used.");
    }
    if (error instanceof SyntaxError) return fail(400, "This email change link is invalid.");
    if (saasDatabaseErrorCodes(error).includes("23505")) {
      return fail(409, "That email address is already associated with an account. Request a new link with a different address.");
    }
    console.error("[saas email change] confirmation failed:", error);
    return fail(500, "We could not confirm the email change. Please try again.");
  }
}
