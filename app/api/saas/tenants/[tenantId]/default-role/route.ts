// app/api/saas/tenants/[tenantId]/default-role/route.ts
import { withSaasPlatformAdmin } from "@/lib/saas-platform-admin";
import { saasQuery } from "@/lib/saas-db";
import { NextRequest } from "next/server";

/**
 * Assign the platform's default role to a tenant.
 * Only a platform super‑admin (as defined in lib/saas-platform-admin.ts) can call this.
 *
 * POST /api/saas/tenants/:tenantId/default-role
 * Body (optional): { role?: string }
 *   – If omitted, the built‑in DEFAULT_ROLE constant is used.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId: tenantIdStr } = await params;
  const tenantId = Number(tenantIdStr);


  if (!Number.isInteger(tenantId) || tenantId <= 0) {
    return new Response(JSON.stringify({ error: "Invalid tenant id" }), { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const role = (body?.role as string | undefined) ?? DEFAULT_ROLE;

  return await withSaasPlatformAdmin(Number(request.headers.get("x-user-id")), async () => {
    // Ensure the tenant exists
    const tenant = await saasQuery<{ id: number }>(
      `SELECT id FROM tenants WHERE id = $1`,
      [tenantId]
    );
    if (!tenant.rowCount) {
      return new Response(JSON.stringify({ error: "Tenant not found" }), { status: 404 });
    }

    // Upsert the default role for the tenant
    await saasQuery(
      `INSERT INTO tenant_roles (tenant_id, role_name, is_default)
       VALUES ($1, $2, true)
       ON CONFLICT (tenant_id, role_name) DO UPDATE SET is_default = EXCLUDED.is_default;`,
      [tenantId, role]
    );

    return new Response(JSON.stringify({ ok: true, tenantId, role }), { status: 200 });
  });
}

// The role that is considered the platform default. Adjust if your schema uses another name.
const DEFAULT_ROLE = "member";
