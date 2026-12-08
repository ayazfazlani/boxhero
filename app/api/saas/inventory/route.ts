import { NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import { saasQuery, saasTransaction, withSaasTenant } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

class InventoryRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    const searchParams = new URL(request.url).searchParams;
    const requestedStore = searchParams.get("storeId");
    const analyticsSearch = searchParams.get("search")?.trim().toLowerCase() ?? "";
    const analyticsStart = searchParams.get("from");
    const analyticsEnd = searchParams.get("to");
    const storeId = requestedStore === null ? user.stores[0]?.id : Number(requestedStore);
    if (!Number.isSafeInteger(storeId) || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "inventory.read", storeId!)) {
      return fail(403, "You do not have permission to view this store’s inventory.");
    }

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const store = await saasQuery<{ id: string; name: string; default_currency: string }>(
        `SELECT id, name, default_currency FROM stores
         WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
        [user.organization.id, storeId]
      );
      if (!store.rowCount) return null;
      const imageTable = await saasQuery<{ available: boolean }>(
        "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
      );
      const productImageSelect = imageTable.rows[0].available
        ? `COALESCE(p.featured_image_url, (
             SELECT pi.image_url FROM product_images pi
             WHERE pi.organization_id = p.organization_id
               AND pi.store_id = p.store_id AND pi.product_id = p.id
             ORDER BY pi.sort_order, pi.id LIMIT 1
           )) AS featured_image_url`
        : "p.featured_image_url";

      const [locations, variants, movements, summary, limitsBarcode, itemAnalytics] = await Promise.all([
        saasQuery(
          `SELECT id, name, city, is_default FROM store_locations
           WHERE organization_id = $1 AND store_id = $2
           ORDER BY is_default DESC, name`,
          [user.organization.id, storeId]
        ),
        saasQuery(
          `SELECT v.id AS variant_id, v.sku,
                  CASE WHEN EXISTS (
                    SELECT 1 FROM subscriptions s
                    JOIN plan_features pf ON pf.plan_id = s.plan_id
                    WHERE s.organization_id = v.organization_id
                      AND s.status IN ('trialing', 'active')
                      AND pf.feature_key = 'barcode_scanning' AND pf.enabled = true
                  ) THEN v.barcode ELSE NULL END AS barcode,
                  v.options, v.price, v.cost, v.currency,
                  p.id AS product_id, p.name AS product_name,
                  ${productImageSelect},
                  p.category_name,
                  COALESCE(SUM(ib.quantity), 0) AS quantity,
                  COALESCE(jsonb_agg(jsonb_build_object(
                    'locationId', sl.id, 'locationName', sl.name, 'quantity', ib.quantity
                  )) FILTER (WHERE sl.id IS NOT NULL), '[]'::jsonb) AS stock_by_location
           FROM product_variants v
           JOIN products p ON p.organization_id = v.organization_id
             AND p.store_id = v.store_id AND p.id = v.product_id
           LEFT JOIN inventory_balances ib ON ib.organization_id = v.organization_id
             AND ib.store_id = v.store_id AND ib.variant_id = v.id
           LEFT JOIN store_locations sl ON sl.organization_id = ib.organization_id
             AND sl.store_id = ib.store_id AND sl.id = ib.location_id
           WHERE v.organization_id = $1 AND v.store_id = $2
             AND v.active = true AND p.status = 'active'
           GROUP BY v.id, p.id
           ORDER BY p.name, v.id`,
          [user.organization.id, storeId]
        ),
        saasQuery(
          `SELECT m.id, m.variant_id, m.movement_type, m.quantity_delta, m.unit_cost, m.reference_type,
                  m.created_at, p.name AS product_name, v.sku, v.options,
                  sl.name AS location_name, u.name AS actor_name
           FROM inventory_movements m
           JOIN product_variants v ON v.organization_id = m.organization_id
             AND v.store_id = m.store_id AND v.id = m.variant_id
           JOIN products p ON p.organization_id = v.organization_id
             AND p.store_id = v.store_id AND p.id = v.product_id
           JOIN store_locations sl ON sl.organization_id = m.organization_id
             AND sl.store_id = m.store_id AND sl.id = m.location_id
           LEFT JOIN users u ON u.id = m.actor_user_id
           WHERE m.organization_id = $1 AND m.store_id = $2
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT 200`,
          [user.organization.id, storeId]
        ),
        saasQuery(
          `SELECT
             (SELECT count(*) FROM products p
              WHERE p.organization_id = $1 AND p.store_id = $2 AND p.status = 'active') AS product_count,
             (SELECT COALESCE(sum(ib.quantity), 0) FROM inventory_balances ib
              WHERE ib.organization_id = $1 AND ib.store_id = $2) AS units_on_hand,
             (SELECT count(*) FROM inventory_balances ib
              WHERE ib.organization_id = $1 AND ib.store_id = $2 AND ib.quantity <= 5) AS low_stock_count,
             (SELECT COALESCE(sum(ib.quantity * v.cost), 0)
              FROM inventory_balances ib JOIN product_variants v
                ON v.organization_id = ib.organization_id AND v.store_id = ib.store_id
                AND v.id = ib.variant_id
              WHERE ib.organization_id = $1 AND ib.store_id = $2) AS inventory_value,
             (SELECT count(*) FROM inventory_movements m
              WHERE m.organization_id = $1 AND m.store_id = $2
                AND m.created_at >= now() - interval '30 days') AS movement_count,
             (SELECT COALESCE(sum(abs(m.quantity_delta)), 0)
              FROM inventory_movements m WHERE m.organization_id = $1 AND m.store_id = $2
                AND m.movement_type = 'sale' AND m.created_at >= now() - interval '30 days') AS sold_units_30d,
             (SELECT COALESCE(sum(abs(m.quantity_delta) * v.price), 0)
              FROM inventory_movements m JOIN product_variants v
                ON v.organization_id = m.organization_id AND v.store_id = m.store_id AND v.id = m.variant_id
              WHERE m.organization_id = $1 AND m.store_id = $2
                AND m.movement_type = 'sale' AND m.created_at >= now() - interval '30 days') AS estimated_sales_30d,
             (SELECT COALESCE(sum(abs(m.quantity_delta) * COALESCE(m.unit_cost, v.cost)), 0)
              FROM inventory_movements m JOIN product_variants v
                ON v.organization_id = m.organization_id AND v.store_id = m.store_id AND v.id = m.variant_id
              WHERE m.organization_id = $1 AND m.store_id = $2
                AND m.movement_type = 'sale' AND m.created_at >= now() - interval '30 days') AS estimated_cogs_30d`,
          [user.organization.id, storeId]
        ),
        saasQuery<{ enabled: boolean }>(
          `SELECT pf.enabled FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
           WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active')
             AND pf.feature_key = 'barcode_scanning'`,
          [user.organization.id]
        ),
        saasQuery(
          `WITH item_totals AS (
             SELECT v.id AS variant_id,
                    COALESCE(sum(m.quantity_delta) FILTER (
                      WHERE m.movement_type = 'receipt'
                        AND m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ), 0) AS stock_in_30d,
                    COALESCE(sum(abs(m.quantity_delta)) FILTER (
                      WHERE m.movement_type = 'sale'
                        AND m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ), 0) AS stock_out_30d,
                    COALESCE(sum(m.quantity_delta) FILTER (
                      WHERE m.movement_type = 'adjustment'
                        AND m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ), 0) AS adjustments_30d,
                    count(DISTINCT m.created_at::date) FILTER (
                      WHERE m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ) AS movement_days_30d,
                    count(DISTINCT m.created_at::date) FILTER (
                      WHERE m.movement_type = 'receipt'
                        AND m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ) AS stock_in_days_30d,
                    count(DISTINCT m.created_at::date) FILTER (
                      WHERE m.movement_type = 'sale'
                        AND m.created_at >= COALESCE($3::date::timestamptz, now() - interval '30 days')
                        AND m.created_at < COALESCE($4::date::timestamptz + interval '1 day', now() + interval '1 day')
                    ) AS stock_out_days_30d,
                    max(m.created_at) AS last_movement_at
             FROM product_variants v
             LEFT JOIN inventory_movements m
               ON m.organization_id = v.organization_id
              AND m.store_id = v.store_id
              AND m.variant_id = v.id
             WHERE v.organization_id = $1 AND v.store_id = $2 AND v.active = true
             GROUP BY v.id
           )
           SELECT v.id AS variant_id, p.id AS product_id, p.name AS product_name,
                  p.category_name, v.sku, v.options, v.price, v.cost, v.currency,
                  COALESCE(sum(ib.quantity), 0) AS quantity,
                  it.stock_in_30d, it.stock_out_30d, it.adjustments_30d,
                  it.movement_days_30d, it.stock_in_days_30d, it.stock_out_days_30d,
                  it.last_movement_at
           FROM item_totals it
           JOIN product_variants v ON v.id = it.variant_id
           JOIN products p ON p.organization_id = v.organization_id
             AND p.store_id = v.store_id AND p.id = v.product_id
           LEFT JOIN inventory_balances ib
             ON ib.organization_id = v.organization_id
            AND ib.store_id = v.store_id
            AND ib.variant_id = v.id
           WHERE v.organization_id = $1 AND v.store_id = $2
             AND v.active = true AND p.status = 'active'
             AND ($5 = '' OR lower(p.name) LIKE '%' || $5 || '%' OR lower(COALESCE(v.sku, '')) LIKE '%' || $5 || '%')
           GROUP BY v.id, p.id, it.stock_in_30d, it.stock_out_30d,
                    it.adjustments_30d, it.movement_days_30d,
                    it.stock_in_days_30d, it.stock_out_days_30d, it.last_movement_at
           ORDER BY p.name, v.id`,
          [user.organization.id, storeId, analyticsStart, analyticsEnd, analyticsSearch]
        ),
      ]);
      const currentSummary = summary.rows[0];
      const soldUnits30d = Number(currentSummary.sold_units_30d);
      const inventoryValue = Number(currentSummary.inventory_value);
      const analyticsDays = analyticsStart && analyticsEnd
        ? Math.max(1, (new Date(`${analyticsEnd}T00:00:00Z`).getTime() -
            new Date(`${analyticsStart}T00:00:00Z`).getTime()) / 86_400_000 + 1)
        : 30;
      const enhancedItemAnalytics = itemAnalytics.rows.map((item) => {
        const quantity = Number(item.quantity);
        const cost = Number(item.cost);
        const assets = quantity * cost;
        const stockIn = Number(item.stock_in_30d);
        const stockOut = Number(item.stock_out_30d);
        const avgDailyIn = stockIn / analyticsDays;
        const avgDailyOut = stockOut / analyticsDays;
        return {
          ...item,
          average_quantity: quantity,
          inventory_assets: assets,
          turnover_ratio: assets > 0 ? stockOut / assets : 0,
          stock_out_days_estimate: avgDailyOut > 0 ? Math.floor(quantity / avgDailyOut) : 0,
          avg_daily_stock_in: avgDailyIn,
          avg_daily_stock_out: avgDailyOut,
        };
      });
      return {
        store: store.rows[0],
        locations: locations.rows,
        variants: variants.rows,
        movements: movements.rows,
        itemAnalytics: enhancedItemAnalytics,
        barcodeScanningEnabled: limitsBarcode.rows[0]?.enabled === true,
        summary: {
          ...currentSummary,
          average_daily_units_sold_30d: soldUnits30d / 30,
          stock_cover_days: soldUnits30d > 0
            ? Number(currentSummary.units_on_hand) / (soldUnits30d / 30)
            : null,
          inventory_turnover_ratio_30d: inventoryValue > 0
            ? Number(currentSummary.estimated_cogs_30d) / inventoryValue
            : null,
        },
      };
    });

    if (!result) return fail(404, "Store not found.");
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas inventory GET] request failed:", error);
    return fail(500, "We could not load inventory.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    let value: unknown;
    try {
      value = await request.json();
    } catch {
      return fail(400, "Enter valid stock movement details.");
    }
    if (!isRecord(value)) return fail(400, "Enter valid stock movement details.");
    const storeId = Number(value.storeId);
    if (!Number.isSafeInteger(storeId) || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "inventory.manage", storeId)) {
      return fail(403, "You do not have permission to change stock in this store.");
    }

    if (Array.isArray(value.items)) {
      if (value.items.length < 1 || value.items.length > 100) {
        return fail(400, "Select between 1 and 100 products.");
      }
      const batchKind = value.kind === undefined ? "sale" : value.kind;
      if (batchKind !== "sale" && batchKind !== "receipt") {
        return fail(400, "Choose a valid stock movement type.");
      }
      const locationId = Number(value.locationId);
      if (!Number.isSafeInteger(locationId) || locationId < 1) {
        return fail(400, "Choose a location in this store.");
      }
      const items: Array<{ variantId: number; quantity: number; unitPrice?: number }> = [];
      const seenVariantIds = new Set<number>();
      for (const candidate of value.items) {
        if (!isRecord(candidate)) return fail(400, "Enter valid selected product quantities.");
        const variantId = Number(candidate.variantId);
        const quantity = Number(candidate.quantity);
        const rawUnitPrice = candidate.unitPrice;
        const unitPrice =
          rawUnitPrice === undefined || rawUnitPrice === null || rawUnitPrice === ""
            ? undefined
            : Number(rawUnitPrice);
        if (
          !Number.isSafeInteger(variantId) ||
          variantId < 1 ||
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 1_000_000 ||
          seenVariantIds.has(variantId) ||
          (unitPrice !== undefined && (!Number.isFinite(unitPrice) || unitPrice < 0))
        ) {
          return fail(400, "Each selected product needs a unique variant, a positive whole-number quantity, and a valid price.");
        }
        seenVariantIds.add(variantId);
        items.push({ variantId, quantity, unitPrice });
      }

      const billingRaw = isRecord(value.billing) ? value.billing : {};
      const discountType = billingRaw.discountType === "percent" ? "percent" : "fixed";
      const discountValue =
        billingRaw.discountValue === undefined || billingRaw.discountValue === ""
          ? 0
          : Number(billingRaw.discountValue);
      const taxRate =
        billingRaw.taxRate === undefined || billingRaw.taxRate === ""
          ? 0
          : Number(billingRaw.taxRate);
      const paymentMethod = ["cash", "card", "online", "credit"].includes(String(billingRaw.paymentMethod))
        ? String(billingRaw.paymentMethod)
        : "cash";
      const paidAmountInput =
        billingRaw.paidAmount === undefined || billingRaw.paidAmount === null || billingRaw.paidAmount === ""
          ? null
          : Number(billingRaw.paidAmount);
      const customerName = typeof billingRaw.customerName === "string" ? billingRaw.customerName.trim().slice(0, 120) : "";
      const customerPhone = typeof billingRaw.customerPhone === "string" ? billingRaw.customerPhone.trim().slice(0, 40) : "";
      const notes = typeof billingRaw.notes === "string" ? billingRaw.notes.trim().slice(0, 400) : "";

      if (
        !Number.isFinite(discountValue) ||
        discountValue < 0 ||
        (discountType === "percent" && discountValue > 100) ||
        !Number.isFinite(taxRate) ||
        taxRate < 0 ||
        taxRate > 100 ||
        (paidAmountInput !== null && (!Number.isFinite(paidAmountInput) || paidAmountInput < 0))
      ) {
        return fail(400, "Enter valid discount, tax, and payment amounts.");
      }

      try {
        return await withSaasTenant(user.organization.id, user.id, async () =>
          saasTransaction(async () => {
            const location = await saasQuery<{ name: string; city: string | null }>(
              `SELECT name, city FROM store_locations
               WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
              [user.organization.id, storeId, locationId]
            );
            if (!location.rowCount) {
              throw new InventoryRequestError("Choose a location in this store.", 400);
            }
            const storeInfo = await saasQuery<{ name: string; default_currency: string }>(
              `SELECT name, default_currency FROM stores
               WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
              [user.organization.id, storeId]
            );

            const variantIds = items.map((item) => item.variantId);
            const validVariants = await saasQuery<{ id: string }>(
              `SELECT id FROM product_variants
               WHERE organization_id = $1 AND store_id = $2 AND id = ANY($3::bigint[])
                 AND active = true`,
              [user.organization.id, storeId, variantIds]
            );
            if (validVariants.rowCount !== items.length) {
              throw new InventoryRequestError("One or more selected products are no longer available.", 409);
            }
            const activeProducts = await saasQuery<{
              variant_id: string;
              product_name: string;
              sku: string | null;
              options: Record<string, string>;
              price: string;
              currency: string;
            }>(
              `SELECT v.id AS variant_id, p.name AS product_name, v.sku, v.options, v.price, v.currency
               FROM product_variants v
               JOIN products p ON p.organization_id = v.organization_id
                 AND p.store_id = v.store_id AND p.id = v.product_id
               WHERE v.organization_id = $1 AND v.store_id = $2
                 AND v.id = ANY($3::bigint[]) AND v.active = true AND p.status = 'active'`,
              [user.organization.id, storeId, variantIds]
            );
            if (activeProducts.rowCount !== items.length) {
              throw new InventoryRequestError("One or more selected products are no longer available.", 409);
            }
            const variantMetaById = new Map(
              activeProducts.rows.map((row) => [Number(row.variant_id), row])
            );

            const quantityByVariant = new Map<number, number>();
            if (batchKind === "sale") {
              for (const variantId of [...variantIds].sort((a, b) => a - b)) {
                await saasQuery(
                  `INSERT INTO inventory_balances(
                     organization_id, store_id, location_id, variant_id, quantity
                   ) VALUES ($1, $2, $3, $4, 0)
                   ON CONFLICT (organization_id, store_id, location_id, variant_id) DO NOTHING`,
                  [user.organization.id, storeId, locationId, variantId]
                );
              }
              const balances = await saasQuery<{ variant_id: string; quantity: string }>(
                `SELECT variant_id, quantity FROM inventory_balances
                 WHERE organization_id = $1 AND store_id = $2 AND location_id = $3
                   AND variant_id = ANY($4::bigint[])
                 ORDER BY variant_id FOR UPDATE`,
                [user.organization.id, storeId, locationId, variantIds]
              );
              for (const balance of balances.rows) {
                quantityByVariant.set(Number(balance.variant_id), Number(balance.quantity));
              }
              for (const item of items) {
                if ((quantityByVariant.get(item.variantId) ?? 0) < item.quantity) {
                  throw new InventoryRequestError(
                    "There is not enough stock at this location for one or more selected products.",
                    409
                  );
                }
              }
            }

            if (batchKind === "receipt") {
              for (const item of items) {
                const balance = await saasQuery<{ quantity: string }>(
                  `INSERT INTO inventory_balances(
                     organization_id, store_id, location_id, variant_id, quantity
                   ) VALUES ($1, $2, $3, $4, $5::numeric)
                   ON CONFLICT (organization_id, store_id, location_id, variant_id)
                   DO UPDATE SET quantity = inventory_balances.quantity + EXCLUDED.quantity,
                                 updated_at = now()
                   RETURNING quantity`,
                  [user.organization.id, storeId, locationId, item.variantId, item.quantity]
                );
                await saasQuery(
                  `INSERT INTO inventory_movements(
                     organization_id, store_id, location_id, variant_id, actor_user_id,
                     movement_type, quantity_delta, reference_type
                   ) VALUES ($1, $2, $3, $4, $5, 'receipt', $6::numeric, 'manual_batch_receipt')`,
                  [user.organization.id, storeId, locationId, item.variantId, user.id, item.quantity]
                );
                quantityByVariant.set(item.variantId, Number(balance.rows[0].quantity));
              }
            }

            let receipt: Record<string, unknown> | null = null;
            if (batchKind === "sale") {
              const currency =
                storeInfo.rows[0]?.default_currency ??
                activeProducts.rows[0]?.currency ??
                "USD";
              const receiptItems = items.map((item) => {
                const meta = variantMetaById.get(item.variantId)!;
                const unitPrice = item.unitPrice !== undefined ? item.unitPrice : Number(meta.price);
                const lineTotal = unitPrice * item.quantity;
                return {
                  variantId: item.variantId,
                  productName: meta.product_name,
                  sku: meta.sku,
                  options: meta.options ?? {},
                  quantity: item.quantity,
                  unitPrice,
                  lineTotal,
                };
              });
              const subtotal = receiptItems.reduce((sum, item) => sum + item.lineTotal, 0);
              const rawDiscount =
                discountType === "percent" ? (subtotal * discountValue) / 100 : discountValue;
              const discountTotal = Math.min(subtotal, Math.max(0, Number(rawDiscount.toFixed(2))));
              const taxableAmount = Math.max(0, subtotal - discountTotal);
              const taxTotal = Number(((taxableAmount * taxRate) / 100).toFixed(2));
              const total = Number((taxableAmount + taxTotal).toFixed(2));
              const paidAmount =
                paidAmountInput !== null
                  ? Number(paidAmountInput.toFixed(2))
                  : paymentMethod === "credit"
                    ? 0
                    : total;
              const changeAmount = Math.max(0, Number((paidAmount - total).toFixed(2)));
              const balanceDue = Math.max(0, Number((total - paidAmount).toFixed(2)));

              let customerId: number | null = null;
              if (customerName || customerPhone) {
                const customer = await saasQuery<{ id: string }>(
                  `INSERT INTO customers(organization_id, store_id, name, phone)
                   VALUES ($1, $2, $3, $4) RETURNING id`,
                  [
                    user.organization.id,
                    storeId,
                    customerName || "Walk-in Customer",
                    customerPhone || null,
                  ]
                );
                customerId = Number(customer.rows[0].id);
              }

              const orderNumber = `POS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
              const order = await saasQuery<{ id: string; order_number: string; created_at: string }>(
                `INSERT INTO orders(
                   organization_id, store_id, location_id, customer_id, order_number,
                   source, status, currency, subtotal, discount_total, tax_total, total,
                   payment_method, paid_amount, change_amount, notes
                 ) VALUES ($1, $2, $3, $4, $5, 'pos', 'confirmed', $6, $7, $8, $9, $10, $11, $12, $13, $14)
                 RETURNING id, order_number, created_at`,
                [
                  user.organization.id,
                  storeId,
                  locationId,
                  customerId,
                  orderNumber,
                  currency,
                  subtotal,
                  discountTotal,
                  taxTotal,
                  total,
                  paymentMethod,
                  paidAmount,
                  changeAmount,
                  notes || null,
                ]
              );
              const orderId = Number(order.rows[0].id);
              for (const line of receiptItems) {
                await saasQuery(
                  `INSERT INTO order_items(
                     organization_id, store_id, order_id, variant_id, product_name,
                     variant_options, quantity, unit_price, line_total
                   ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
                  [
                    user.organization.id,
                    storeId,
                    orderId,
                    line.variantId,
                    line.productName,
                    JSON.stringify(line.options),
                    line.quantity,
                    line.unitPrice,
                    line.lineTotal,
                  ]
                );
              }
              for (const line of receiptItems) {
                const balance = await saasQuery<{ quantity: string }>(
                  `UPDATE inventory_balances
                   SET quantity = quantity - $5::numeric, updated_at = now()
                   WHERE organization_id = $1 AND store_id = $2 AND location_id = $3
                     AND variant_id = $4 AND quantity >= $5::numeric
                   RETURNING quantity`,
                  [user.organization.id, storeId, locationId, line.variantId, line.quantity]
                );
                if (!balance.rowCount) {
                  throw new InventoryRequestError(
                    "There is not enough stock at this location for one or more selected products.",
                    409
                  );
                }
                await saasQuery(
                  `INSERT INTO inventory_movements(
                     organization_id, store_id, location_id, variant_id, actor_user_id,
                     movement_type, quantity_delta, reference_type
                   ) VALUES ($1, $2, $3, $4, $5, 'sale', $6::numeric, 'manual_batch_issue')`,
                  [user.organization.id, storeId, locationId, line.variantId, user.id, -line.quantity]
                );
                quantityByVariant.set(line.variantId, Number(balance.rows[0].quantity));
              }
              receipt = {
                orderId,
                orderNumber: order.rows[0].order_number,
                createdAt: order.rows[0].created_at,
                status: "confirmed",
                storeName: storeInfo.rows[0]?.name ?? "Store",
                locationName: location.rows[0].name,
                locationCity: location.rows[0].city,
                cashierName: user.name,
                customerName: customerName || null,
                customerPhone: customerPhone || null,
                currency,
                subtotal,
                discountTotal,
                taxRate,
                taxTotal,
                total,
                paymentMethod,
                paidAmount,
                changeAmount,
                balanceDue,
                notes: notes || null,
                items: receiptItems,
              };
            }

            await saasQuery(
              `INSERT INTO audit_events(organization_id, actor_user_id, action, resource_type, metadata)
               VALUES ($1, $2, $3, 'inventory', $4::jsonb)`,
              [
                user.organization.id,
                user.id,
                `inventory.${batchKind}.batch`,
                JSON.stringify({ storeId, locationId, items }),
              ]
            );
            return NextResponse.json(
              {
                message: `${items.length} product${items.length === 1 ? "" : "s"} ${batchKind === "sale" ? "issued" : "received"} successfully.`,
                items: items.map((item) => ({
                  variantId: item.variantId,
                  quantity: item.quantity,
                  balance: quantityByVariant.get(item.variantId),
                })),
                ...(receipt ? { receipt } : {}),
              },
              { headers: { "cache-control": "no-store" } }
            );
          })
        );
      } catch (error) {
        if (error instanceof InventoryRequestError) return fail(error.status, error.message);
        throw error;
      }
    }

    const locationId = Number(value.locationId);
    const variantId = Number(value.variantId);
    const kind = value.kind;
    const requestedQuantity = Number(value.quantity);
    if (
      ![locationId, variantId].every(Number.isSafeInteger) ||
      !["receipt", "sale", "adjustment"].includes(String(kind)) ||
      !Number.isFinite(requestedQuantity) ||
      requestedQuantity === 0 ||
      Math.abs(requestedQuantity) > 1_000_000 ||
      Math.round(requestedQuantity * 10_000) !== requestedQuantity * 10_000 ||
      (kind !== "adjustment" && requestedQuantity < 0)
    ) {
      return fail(400, "Choose a valid product and location and enter a valid quantity.");
    }
    const delta = kind === "sale" ? -requestedQuantity : requestedQuantity;
    const unitCost = value.unitCost === undefined || value.unitCost === ""
      ? null
      : Number(value.unitCost);
    if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      return fail(400, "Enter a valid non-negative unit cost.");
    }

    return await withSaasTenant(user.organization.id, user.id, async () =>
      saasTransaction(async () => {
        const valid = await saasQuery(
          `SELECT 1 FROM store_locations l
           JOIN product_variants v ON v.organization_id = l.organization_id
             AND v.store_id = l.store_id AND v.id = $4 AND v.active = true
           JOIN products p ON p.organization_id = v.organization_id
             AND p.store_id = v.store_id AND p.id = v.product_id AND p.status = 'active'
           WHERE l.organization_id = $1 AND l.store_id = $2 AND l.id = $3`,
          [user.organization.id, storeId, locationId, variantId]
        );
        if (!valid.rowCount) return fail(404, "Choose an active product and location in this store.");

        const balance = await saasQuery<{ quantity: string }>(
          `WITH current_balance AS (
             SELECT quantity
             FROM inventory_balances
             WHERE organization_id = $1 AND store_id = $2
               AND location_id = $3 AND variant_id = $4
           )
           INSERT INTO inventory_balances(
             organization_id, store_id, location_id, variant_id, quantity
           )
           SELECT $1, $2, $3, $4, $5::numeric
           WHERE COALESCE((SELECT quantity FROM current_balance), 0) + $5::numeric >= 0
           ON CONFLICT (organization_id, store_id, location_id, variant_id)
           DO UPDATE SET quantity = inventory_balances.quantity + EXCLUDED.quantity,
                         updated_at = now()
           WHERE inventory_balances.quantity + EXCLUDED.quantity >= 0
           RETURNING quantity`,
          [user.organization.id, storeId, locationId, variantId, delta]
        );
        if (!balance.rowCount) return fail(409, "There is not enough stock at this location.");

        await saasQuery(
          `INSERT INTO inventory_movements(
             organization_id, store_id, location_id, variant_id, actor_user_id,
             movement_type, quantity_delta, unit_cost, reference_type
           ) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8::numeric, $9)`,
          [
            user.organization.id,
            storeId,
            locationId,
            variantId,
            user.id,
            kind,
            delta,
            unitCost,
            kind === "adjustment" ? "manual_adjustment" : "manual",
          ]
        );
        await saasQuery(
          `INSERT INTO audit_events(organization_id, actor_user_id, action, resource_type, resource_id, metadata)
           VALUES ($1, $2, $3, 'inventory', $4, $5::jsonb)`,
          [
            user.organization.id,
            user.id,
            `inventory.${kind}`,
            String(variantId),
            JSON.stringify({ storeId, locationId, quantityDelta: delta }),
          ]
        );
        return NextResponse.json(
          { message: "Stock movement saved.", quantity: Number(balance.rows[0].quantity) },
          { headers: { "cache-control": "no-store" } }
        );
      })
    );
  } catch (error) {
    console.error("[saas inventory POST] request failed:", error);
    return fail(500, "We could not save this stock movement.");
  }
}
