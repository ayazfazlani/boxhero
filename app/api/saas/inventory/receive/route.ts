import { NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import { saasQuery, saasTransaction, withSaasTenant } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) =>
  NextResponse.json(
    { error },
    { status, headers: { "cache-control": "no-store" } }
  );

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    let value: unknown;
    try {
      value = await request.json();
    } catch {
      return fail(400, "Enter valid stock receipt details.");
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return fail(400, "Enter valid stock receipt details.");
    }
    const body = value as Record<string, unknown>;
    const storeId = Number(body.storeId);
    const locationId = Number(body.locationId);
    const variantId = Number(body.variantId);
    const quantity = Number(body.quantity);
    const unitCost = body.unitCost === undefined ? null : Number(body.unitCost);
    if (
      ![storeId, locationId, variantId].every(Number.isSafeInteger) ||
      !user.stores.some((store) => store.id === storeId) ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > 1_000_000 ||
      (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0))
    ) {
      return fail(400, "Choose a store and location and enter a positive whole-number quantity.");
    }
    if (!hasSaasPermission(user, "inventory.manage", storeId)) {
      return fail(403, "You do not have permission to receive inventory in this store.");
    }

    return await withSaasTenant(user.organization.id, user.id, async () =>
      saasTransaction(async () => {
      const location = await saasQuery(
        `SELECT 1 FROM store_locations
         WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
        [user.organization.id, storeId, locationId]
      );
      if (!location.rowCount) return fail(400, "Choose a location in this store.");

      const variant = await saasQuery(
        `SELECT 1 FROM product_variants
         WHERE organization_id = $1 AND store_id = $2 AND id = $3 AND active = true`,
        [user.organization.id, storeId, variantId]
      );
      if (!variant.rowCount) return fail(404, "Product variant not found in this store.");

      await saasQuery(
        `INSERT INTO inventory_balances(
           organization_id, store_id, location_id, variant_id, quantity
         ) VALUES ($1, $2, $3, $4, $5::numeric)
         ON CONFLICT (organization_id, store_id, location_id, variant_id)
         DO UPDATE SET quantity = inventory_balances.quantity + EXCLUDED.quantity,
                       updated_at = now()`,
        [user.organization.id, storeId, locationId, variantId, quantity]
      );
      await saasQuery(
        `INSERT INTO inventory_movements(
           organization_id, store_id, location_id, variant_id, actor_user_id,
           movement_type, quantity_delta, unit_cost, reference_type
         ) VALUES ($1, $2, $3, $4, $5, 'receipt', $6::numeric, $7::numeric, 'manual_receipt')`,
        [
          user.organization.id,
          storeId,
          locationId,
          variantId,
          user.id,
          quantity,
          unitCost,
        ]
      );
      const balance = await saasQuery<{ quantity: string }>(
        `SELECT quantity FROM inventory_balances
         WHERE organization_id = $1 AND store_id = $2
           AND location_id = $3 AND variant_id = $4`,
        [user.organization.id, storeId, locationId, variantId]
      );
      return NextResponse.json(
        { message: "Stock received.", quantity: Number(balance.rows[0].quantity) },
        { headers: { "cache-control": "no-store" } }
      );
      })
    );
  } catch (error) {
    console.error("[saas inventory receive] request failed:", error);
    return fail(500, "We could not receive this stock.");
  }
}
