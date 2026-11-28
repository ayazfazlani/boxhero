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

    const rawStoreId = new URL(request.url).searchParams.get("storeId");
    const storeId = rawStoreId === null ? user.stores[0]?.id : Number(rawStoreId);
    if (!Number.isSafeInteger(storeId) || storeId! < 1 ||
        !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "catalog.read", storeId!) &&
        !hasSaasPermission(user, "stores.manage", storeId!)) {
      return fail(403, "You do not have permission to view this store’s products.");
    }

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const store = await saasQuery<{ id: string; name: string; default_currency: string }>(
        `SELECT id, name, default_currency FROM stores
         WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
        [user.organization.id, storeId]
      );
      if (!store.rowCount) return { status: 404 as const };

      const entitlement = await saasQuery<{ enabled: boolean }>(
        `SELECT pf.enabled
         FROM subscriptions s
         JOIN plan_features pf ON pf.plan_id = s.plan_id
         WHERE s.organization_id = $1
           AND s.status IN ('trialing', 'active')
           AND pf.feature_key = 'barcode_scanning'
         LIMIT 1`,
        [user.organization.id]
      );
      if (entitlement.rows[0]?.enabled !== true) return { status: 402 as const };

      const variants = await saasQuery<{
        variant_id: string;
        product_name: string;
        sku: string | null;
        barcode: string | null;
        options: Record<string, string>;
        price: string;
        currency: string;
      }>(
        `SELECT v.id AS variant_id, p.name AS product_name, v.sku, v.barcode,
                v.options, v.price, v.currency
         FROM products p
         JOIN product_variants v
           ON v.organization_id = p.organization_id
          AND v.store_id = p.store_id AND v.product_id = p.id
         WHERE p.organization_id = $1 AND p.store_id = $2
           AND p.status = 'active' AND v.active = true
         ORDER BY p.name, v.id`,
        [user.organization.id, storeId]
      );
      return { status: 200 as const, store: store.rows[0], variants: variants.rows };
    });

    if (result.status === 404) return fail(404, "Store not found.");
    if (result.status === 402) {
      return fail(402, "Bulk barcode labels are not included in your current plan.");
    }
    return NextResponse.json(
      { store: result.store, variants: result.variants },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    console.error("[saas labels GET] request failed:", error);
    return fail(500, "We could not load product labels.");
  }
}
