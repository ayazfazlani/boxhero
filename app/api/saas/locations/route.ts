import { NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import { saasQuery, withSaasTenant } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");

    const storeId = Number(new URL(request.url).searchParams.get("storeId"));
    if (!Number.isSafeInteger(storeId) || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }

    const canReadLocations = [
      "inventory.read",
      "catalog.read",
      "inventory.manage",
      "stores.manage",
    ].some((permission) => hasSaasPermission(user, permission, storeId));
    if (!canReadLocations) return fail(403, "You do not have permission to view this store’s locations.");

    const locations = await withSaasTenant(user.organization.id, user.id, async () =>
      saasQuery<{ id: string | number; name: string; city: string | null; is_default: boolean }>(
        `SELECT id, name, city, is_default FROM store_locations
         WHERE organization_id = $1 AND store_id = $2
         ORDER BY is_default DESC, name`,
        [user.organization.id, storeId]
      )
    );

    return NextResponse.json({
      locations: locations.rows.map((location) => ({ ...location, id: String(location.id) })),
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas locations GET] request failed:", error);
    return fail(500, "We could not load store locations.");
  }
}
