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
    const name = value && "name" in value && typeof value.name === "string" ? value.name.trim() : "";
    const password = value && "password" in value && typeof value.password === "string" ? value.password : "";

    if (token.length < 32 || token.length > 200) {
      return NextResponse.json({ error: "This invitation link is invalid or expired." }, { status: 422 });
    }
    if (name.length < 2 || name.length > 120 || password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: "Enter your name and a password between 8 and 128 characters." },
        { status: 400 }
      );
    }

    await saasTransaction(async () => {
      const invitation = await saasQuery<{ organization_id: string; user_id: string }>(
        `SELECT organization_id, user_id
         FROM saas_team_invitations
         WHERE token_hash = $1 AND accepted_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [createHash("sha256").update(token).digest("hex")]
      );
      if (!invitation.rowCount) throw new InvitationError();

      const passwordHash = await bcrypt.hash(password, 12);
      const { organization_id: organizationId, user_id: userId } = invitation.rows[0];
      await saasQuery("SELECT set_config('app.user_id', $1, true)", [userId]);
      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [organizationId]);

      const member = await saasQuery(
        `UPDATE organization_memberships
         SET status = 'active'
         WHERE organization_id = $1 AND user_id = $2 AND status = 'invited'`,
        [organizationId, userId]
      );
      if (member.rowCount !== 1) throw new InvitationError();

      await saasQuery(
        `UPDATE users SET name = $2, password = $3, email_verified_at = COALESCE(email_verified_at, now()),
                session_version = session_version + 1, updated_at = now()
         WHERE id = $1`,
        [userId, name, passwordHash]
      );
      await saasQuery(
        "UPDATE saas_team_invitations SET accepted_at = now() WHERE organization_id = $1 AND user_id = $2",
        [organizationId, userId]
      );
    });

    return NextResponse.json(
      { message: "Invitation accepted. You can now sign in with your email and password." },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof InvitationError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Enter valid invitation details." }, { status: 400 });
    }
    console.error("[saas team invitation] acceptance failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json(
      { error: "We could not accept this invitation. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}

class InvitationError extends Error {
  constructor() {
    super("This invitation link is invalid, expired, or already used.");
  }
}
