import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { saasQuery, saasTransaction } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const value = body && typeof body === "object" && !Array.isArray(body) ? body : null;
    const token = value && "token" in value && typeof value.token === "string" ? value.token : "";
    const password = value && "password" in value && typeof value.password === "string" ? value.password : "";

    if (token.length < 32 || token.length > 200) {
      return NextResponse.json({ error: "This password reset link is invalid or expired." }, { status: 422 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: "Choose a password between 8 and 128 characters." }, { status: 400 });
    }

    await saasTransaction(async () => {
      const reset = await saasQuery<{ organization_id: string; user_id: string }>(
        `SELECT organization_id, user_id
         FROM saas_team_password_resets
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [createHash("sha256").update(token).digest("hex")]
      );
      if (!reset.rowCount) throw new PasswordResetError();

      const passwordHash = await bcrypt.hash(password, 12);
      const { organization_id: organizationId, user_id: userId } = reset.rows[0];
      await saasQuery("SELECT set_config('app.user_id', $1, true)", [userId]);
      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [organizationId]);

      const membership = await saasQuery<{ status: string }>(
        "SELECT status FROM organization_memberships WHERE organization_id = $1 AND user_id = $2",
        [organizationId, userId]
      );
      if (!membership.rowCount || membership.rows[0].status !== "active") {
        throw new PasswordResetError();
      }
      await saasQuery(
        `UPDATE users
         SET password = $2, session_version = session_version + 1, updated_at = now()
         WHERE id = $1`,
        [userId, passwordHash]
      );
      await saasQuery(
        "UPDATE saas_team_password_resets SET used_at = now() WHERE organization_id = $1 AND user_id = $2",
        [organizationId, userId]
      );
    });

    return NextResponse.json(
      { message: "Password updated. You can now sign in with your new password." },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof PasswordResetError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Enter a valid password reset request." }, { status: 400 });
    }
    console.error("[saas team password reset] request failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json(
      { error: "We could not update your password. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}

class PasswordResetError extends Error {
  constructor() {
    super("This password reset link is invalid, expired, or already used.");
  }
}
