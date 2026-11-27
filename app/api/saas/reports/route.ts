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

    const { searchParams } = new URL(request.url);
    const requestedStore = searchParams.get("storeId");
    const period = searchParams.get("period") || "month";
    const fromParam = searchParams.get("from")?.trim() || null;
    const toParam = searchParams.get("to")?.trim() || null;

    const storeId = requestedStore === null ? user.stores[0]?.id : Number(requestedStore);
    if (!Number.isSafeInteger(storeId) || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "inventory.read", storeId!)) {
      return fail(403, "You do not have permission to view this store’s sales reports.");
    }

    let intervalDays: number | null = 30;
    if (period === "day") intervalDays = 1;
    else if (period === "week") intervalDays = 7;
    else if (period === "month") intervalDays = 30;
    else if (period === "all") intervalDays = null;

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const store = await saasQuery<{ id: string; name: string; default_currency: string }>(
        `SELECT id, name, default_currency FROM stores
         WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
        [user.organization.id, storeId]
      );
      if (!store.rowCount) return null;

      const dateFilterSql =
        fromParam || toParam
          ? `AND o.created_at >= COALESCE($3::date::timestamptz, '-infinity'::timestamptz)
             AND o.created_at < COALESCE($4::date::timestamptz + interval '1 day', 'infinity'::timestamptz)`
          : intervalDays !== null
            ? intervalDays === 1
              ? `AND o.created_at >= date_trunc('day', now())`
              : `AND o.created_at >= now() - ($3::int * interval '1 day')`
            : "";

      const params: unknown[] =
        fromParam || toParam
          ? [user.organization.id, storeId, fromParam, toParam]
          : intervalDays !== null && intervalDays !== 1
            ? [user.organization.id, storeId, intervalDays]
            : [user.organization.id, storeId];

      const [summaryRes, topProductsRes, dailyRes, ordersRes, barcodePlanRes] = await Promise.all([
        saasQuery<{
          order_count: string;
          total_sales: string;
          units_sold: string;
        }>(
          `SELECT
             COUNT(DISTINCT o.id) AS order_count,
             COALESCE(SUM(o.total), 0) AS total_sales,
             COALESCE((
               SELECT SUM(oi.quantity)
               FROM order_items oi
               JOIN orders o2 ON o2.id = oi.order_id AND o2.organization_id = oi.organization_id AND o2.store_id = oi.store_id
               WHERE o2.organization_id = $1 AND o2.store_id = $2
                 AND o2.status NOT IN ('canceled', 'refunded')
                 ${dateFilterSql.replace(/\bo\./g, "o2.")}
             ), 0) AS units_sold
           FROM orders o
           WHERE o.organization_id = $1 AND o.store_id = $2
             AND o.status NOT IN ('canceled', 'refunded')
             ${dateFilterSql}`,
          params
        ),
        saasQuery<{
          product_name: string;
          units_sold: string;
          revenue: string;
        }>(
          `SELECT
             oi.product_name,
             SUM(oi.quantity) AS units_sold,
             SUM(oi.line_total) AS revenue
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
             AND o.organization_id = oi.organization_id
             AND o.store_id = oi.store_id
           WHERE o.organization_id = $1 AND o.store_id = $2
             AND o.status NOT IN ('canceled', 'refunded')
             ${dateFilterSql}
           GROUP BY oi.product_name
           ORDER BY units_sold DESC, revenue DESC
           LIMIT 5`,
          params
        ),
        saasQuery<{
          sale_date: string;
          order_count: string;
          total_sales: string;
        }>(
          `SELECT
             to_char(o.created_at::date, 'YYYY-MM-DD') AS sale_date,
             COUNT(*) AS order_count,
             COALESCE(SUM(o.total), 0) AS total_sales
           FROM orders o
           WHERE o.organization_id = $1 AND o.store_id = $2
             AND o.status NOT IN ('canceled', 'refunded')
             ${dateFilterSql}
           GROUP BY o.created_at::date
           ORDER BY o.created_at::date DESC
           LIMIT 60`,
          params
        ),
        saasQuery<{
          id: string;
          order_number: string;
          source: string;
          status: string;
          currency: string;
          subtotal: string;
          tax_total: string;
          total: string;
          created_at: string;
          location_name: string | null;
          location_city: string | null;
          items: Array<{
            variantId: number | null;
            productName: string;
            options: Record<string, string>;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
          }>;
        }>(
          `SELECT
             o.id, o.order_number, o.source, o.status, o.currency,
             o.subtotal, o.tax_total, o.total, o.created_at,
             sl.name AS location_name, sl.city AS location_city,
             COALESCE(
               jsonb_agg(
                 jsonb_build_object(
                   'variantId', oi.variant_id,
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
           LEFT JOIN order_items oi ON oi.organization_id = o.organization_id
             AND oi.store_id = o.store_id AND oi.order_id = o.id
           WHERE o.organization_id = $1 AND o.store_id = $2
             ${dateFilterSql}
           GROUP BY o.id, sl.name, sl.city
           ORDER BY o.created_at DESC, o.id DESC
           LIMIT 100`,
          params
        ),
        saasQuery<{ enabled: boolean }>(
          `SELECT pf.enabled FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
           WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active')
             AND pf.feature_key = 'barcode_scanning'`,
          [user.organization.id]
        ),
      ]);

      const orderCount = Number(summaryRes.rows[0]?.order_count ?? 0);
      const totalSales = Number(summaryRes.rows[0]?.total_sales ?? 0);
      const unitsSold = Number(summaryRes.rows[0]?.units_sold ?? 0);

      return {
        store: store.rows[0],
        autoPrintAllowed: barcodePlanRes.rows[0]?.enabled === true,
        summary: {
          orderCount,
          totalSales,
          unitsSold,
          averageTicket: orderCount > 0 ? totalSales / orderCount : 0,
        },
        topProducts: topProductsRes.rows.map((row) => ({
          productName: row.product_name,
          unitsSold: Number(row.units_sold),
          revenue: Number(row.revenue),
        })),
        dailyTotals: dailyRes.rows.map((row) => ({
          date: row.sale_date,
          orderCount: Number(row.order_count),
          totalSales: Number(row.total_sales),
        })),
        orders: ordersRes.rows.map((row) => ({
          id: Number(row.id),
          orderNumber: row.order_number,
          source: row.source,
          status: row.status,
          currency: row.currency,
          subtotal: Number(row.subtotal),
          taxTotal: Number(row.tax_total),
          total: Number(row.total),
          createdAt: row.created_at,
          locationName: row.location_name ?? store.rows[0].name,
          locationCity: row.location_city,
          items: row.items,
        })),
      };
    });

    if (!result) return fail(404, "Store not found.");
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas reports GET] request failed:", error);
    return fail(500, "We could not load sales reports.");
  }
}
