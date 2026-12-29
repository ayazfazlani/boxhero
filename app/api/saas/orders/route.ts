import { NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import { saasQuery, withSaasTenant } from "@/lib/saas-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

class OrderActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");

    const params = new URL(request.url).searchParams;
    const storeId = positiveId(params.get("storeId"));
    if (!storeId || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "inventory.read", storeId)) {
      return fail(403, "You do not have permission to view this store’s orders.");
    }

    const openOnly = params.get("filter") === "open";
    const requestedLimit = Number(params.get("limit") || 100);
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 100)
      : 100;
    const orders = await withSaasTenant(user.organization.id, user.id, async () =>
      saasQuery<{
        id: string;
        order_number: string;
        status: string;
        currency: string;
        total: string;
        created_at: Date;
        location_name: string | null;
        location_city: string | null;
        customer_name: string | null;
        customer_phone: string | null;
        customer_email: string | null;
        notes: string | null;
        items: Array<{
          productName: string;
          options: Record<string, string>;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }>;
      }>(
        `SELECT o.id, o.order_number, o.status, o.currency,
                o.total::float8 AS total, o.created_at, o.notes,
                sl.name AS location_name, sl.city AS location_city,
                c.name AS customer_name, c.phone AS customer_phone,
                c.email AS customer_email,
                COALESCE(
                  jsonb_agg(
                    jsonb_build_object(
                      'productName', oi.product_name,
                      'options', oi.variant_options,
                      'quantity', oi.quantity::float8,
                      'unitPrice', oi.unit_price::float8,
                      'lineTotal', oi.line_total::float8
                    ) ORDER BY oi.id
                  ) FILTER (WHERE oi.id IS NOT NULL),
                  '[]'::jsonb
                ) AS items
         FROM orders o
         LEFT JOIN store_locations sl ON sl.organization_id = o.organization_id
           AND sl.store_id = o.store_id AND sl.id = o.location_id
         LEFT JOIN customers c ON c.organization_id = o.organization_id
           AND c.store_id = o.store_id AND c.id = o.customer_id
         LEFT JOIN order_items oi ON oi.organization_id = o.organization_id
           AND oi.store_id = o.store_id AND oi.order_id = o.id
         WHERE o.organization_id = $1 AND o.store_id = $2 AND o.source = 'storefront'
           AND (NOT $3::boolean OR o.status IN ('pending', 'confirmed'))
         GROUP BY o.id, sl.name, sl.city, c.name, c.phone, c.email
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $4`,
        [user.organization.id, storeId, openOnly, limit]
      )
    );

    return NextResponse.json({
      orders: orders.rows.map((order) => ({
        id: Number(order.id),
        orderNumber: order.order_number,
        status: order.status,
        currency: order.currency,
        total: Number(order.total),
        createdAt: order.created_at,
        locationName: order.location_name,
        locationCity: order.location_city,
        customerName: order.customer_name,
        customerPhone: order.customer_phone,
        customerEmail: order.customer_email,
        notes: order.notes,
        items: order.items,
      })),
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas orders GET] request failed:", error);
    return fail(500, "We could not load public store orders.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return fail(400, "Choose a valid order action.");
    }
    const fields = body as Record<string, unknown>;
    const storeId = positiveId(fields.storeId);
    const orderId = positiveId(fields.orderId);
    const action = fields.action;
    if (!storeId || !orderId || !["confirm", "fulfill", "cancel"].includes(String(action))) {
      return fail(400, "Choose a valid order action.");
    }
    if (!user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "inventory.manage", storeId)) {
      return fail(403, "You do not have permission to update orders in this store.");
    }

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const order = await saasQuery<{
        id: string;
        order_number: string;
        location_id: string | null;
        source: string;
        status: string;
      }>(
        `SELECT id, order_number, location_id, source, status
         FROM orders
         WHERE organization_id = $1 AND store_id = $2 AND id = $3
         FOR UPDATE`,
        [user.organization.id, storeId, orderId]
      );
      if (!order.rowCount || order.rows[0].source !== "storefront") {
        throw new OrderActionError("Public store order not found.", 404);
      }

      const currentStatus = order.rows[0].status;
      const nextStatus = action === "confirm" && currentStatus === "pending"
        ? "confirmed"
        : action === "fulfill" && currentStatus === "confirmed"
          ? "fulfilled"
          : action === "cancel" && ["pending", "confirmed"].includes(currentStatus)
            ? "canceled"
            : null;
      if (!nextStatus) {
        throw new OrderActionError("This order can no longer be changed with that action.", 409);
      }

      if (nextStatus === "canceled") {
        const locationId = positiveId(order.rows[0].location_id);
        if (!locationId) throw new OrderActionError("This order has no stock location to restore.", 409);
        const items = await saasQuery<{
          variant_id: string;
          quantity: string;
          cost: string;
        }>(
          `SELECT oi.variant_id, oi.quantity, v.cost
           FROM order_items oi
           JOIN product_variants v ON v.organization_id = oi.organization_id
             AND v.store_id = oi.store_id AND v.id = oi.variant_id
           WHERE oi.organization_id = $1 AND oi.store_id = $2 AND oi.order_id = $3
           ORDER BY oi.id`,
          [user.organization.id, storeId, orderId]
        );
        if (!items.rowCount) throw new OrderActionError("This order has no items to restore.", 409);

        for (const item of items.rows) {
          await saasQuery(
            `INSERT INTO inventory_balances(
               organization_id, store_id, location_id, variant_id, quantity
             ) VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (organization_id, store_id, location_id, variant_id)
             DO UPDATE SET quantity = inventory_balances.quantity + EXCLUDED.quantity,
                           updated_at = now()`,
            [user.organization.id, storeId, locationId, item.variant_id, item.quantity]
          );
          await saasQuery(
            `INSERT INTO inventory_movements(
               organization_id, store_id, location_id, variant_id, actor_user_id,
               movement_type, quantity_delta, unit_cost, reference_type, reference_id
             ) VALUES ($1, $2, $3, $4, $5, 'return', $6, $7, 'public_store_order_cancel', $8)`,
            [user.organization.id, storeId, locationId, item.variant_id, user.id, item.quantity, item.cost, orderId]
          );
        }
      }

      await saasQuery(
        `UPDATE orders SET status = $4, updated_at = now()
         WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
        [user.organization.id, storeId, orderId, nextStatus]
      );
      await saasQuery(
        `INSERT INTO audit_events(
           organization_id, actor_user_id, action, resource_type, resource_id, metadata
         ) VALUES ($1, $2, $3, 'order', $4, $5::jsonb)`,
        [
          user.organization.id,
          user.id,
          `storefront_order.${nextStatus}`,
          String(orderId),
          JSON.stringify({ orderNumber: order.rows[0].order_number }),
        ]
      );
      return { status: nextStatus };
    });

    return NextResponse.json(
      { message: `Order ${result.status}.`, status: result.status },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof OrderActionError) return fail(error.status, error.message);
    if (error instanceof SyntaxError) return fail(400, "Choose a valid order action.");
    console.error("[saas orders POST] request failed:", error);
    return fail(500, "We could not update this public store order.");
  }
}
