import { NextResponse } from "next/server";
import { createSaasSession, currentSaasUser } from "@/lib/saas-auth";
import { saasQuery, withSaasUser } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    let value: unknown;
    try {
      value = await request.json();
    } catch {
      return fail(400, "Choose a business account.");
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return fail(400, "Choose a business account.");
    }
    const organizationId = Number((value as Record<string, unknown>).organizationId);
    if (!Number.isSafeInteger(organizationId) || organizationId < 1) {
      return fail(400, "Choose a valid business account.");
    }

    const membership = await withSaasUser(user.id, () =>
      saasQuery(
        `SELECT 1
         FROM organization_memberships om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.user_id = $1 AND om.organization_id = $2
           AND om.status = 'active' AND o.status = 'active'`,
        [user.id, organizationId]
      )
    );
    if (!membership.rowCount) return fail(403, "You do not have access to that business account.");

    await createSaasSession(user.id, organizationId);
    return NextResponse.json({ message: "Business account switched." }, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("[saas auth switch organization] request failed:", error);
    return fail(500, "We could not switch business accounts.");
  }
}
