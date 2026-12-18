import { NextResponse } from "next/server";
import { saasQuery, saasTransaction } from "@/lib/saas-db";
import { sanitizeRichTextHtml } from "@/lib/rich-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

function safePositive(value: unknown): number | null {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function safeQuantity(value: unknown): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= 1_000_000 ? number : null;
}

async function findStorefront(slug: string) {
  return saasQuery<{
    organization_id: string;
    store_id: string;
  }>(
    `SELECT organization_id, store_id
     FROM storefronts
     WHERE slug = $1 AND published = true AND public_enabled = true`,
    [slug]
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  try {
    const storefront = await findStorefront(slug);
    if (!storefront.rowCount) return fail(404, "This public store could not be found.");

    const organizationId = Number(storefront.rows[0].organization_id);
    const storeId = Number(storefront.rows[0].store_id);

    const result = await saasTransaction(async () => {
      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [String(organizationId)]);
      const imageTable = await saasQuery<{ available: boolean }>(
        "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
      );
      const productImagesSelect = imageTable.rows[0].available
        ? `COALESCE((
             SELECT jsonb_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
             FROM product_images pi
             WHERE pi.organization_id = p.organization_id
               AND pi.store_id = p.store_id AND pi.product_id = p.id
           ), '[]'::jsonb) AS images`
        : "CASE WHEN p.featured_image_url IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(p.featured_image_url) END AS images";
      const [store, locations, products] = await Promise.all([
        saasQuery(
          `SELECT s.id, COALESCE(fs.name, s.name) AS name, s.slug AS store_slug,
                  s.category_name, s.business_category, s.default_currency,
                  COALESCE(s.settings->>'whatsapp', '') AS whatsapp_phone,
                  fs.slug AS storefront_slug,
                  fs.description, fs.seo_title, fs.seo_description,
                  fs.logo_url, fs.banner_url,
                  fs.settings->'socialLinks' AS social_links
           FROM stores s
           JOIN storefronts fs ON fs.organization_id = s.organization_id
             AND fs.store_id = s.id
           WHERE s.organization_id = $1 AND s.id = $2
             AND fs.published = true AND fs.public_enabled = true`,
          [organizationId, storeId]
        ),
        saasQuery(
          `SELECT l.id, l.name, l.city, l.country_code, l.address_line, l.area, l.province
           FROM store_locations l
           JOIN storefronts fs ON fs.organization_id = l.organization_id
             AND fs.store_id = l.store_id
           WHERE l.organization_id = $1 AND l.store_id = $2
             AND fs.published = true AND fs.public_enabled = true
             AND COALESCE(fs.settings->'locationIds', '[]'::jsonb)
               @> to_jsonb(l.id)
           ORDER BY l.is_default DESC, l.name`,
          [organizationId, storeId]
        ),
        saasQuery(
          `SELECT p.id AS product_id, p.name,
                  COALESCE(p.public_description, p.description) AS description,
                  p.brand, p.category_name, p.public_slug,
                  p.featured_image_url, p.seo_title, p.seo_description,
                  ${productImagesSelect},
                  v.id AS variant_id, v.sku, v.options, v.price, v.currency,
                  COALESCE((
                    SELECT sum(ib.quantity)
                    FROM inventory_balances ib
                    JOIN storefronts fs ON fs.organization_id = ib.organization_id
                      AND fs.store_id = ib.store_id
                    WHERE ib.organization_id = v.organization_id
                      AND ib.store_id = v.store_id
                      AND ib.variant_id = v.id
                      AND fs.published = true AND fs.public_enabled = true
                      AND COALESCE(fs.settings->'locationIds', '[]'::jsonb)
                        @> to_jsonb(ib.location_id)
                  ), 0) AS quantity,
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object('location_id', ib.location_id, 'quantity', ib.quantity))
                    FROM inventory_balances ib
                    WHERE ib.variant_id = v.id
                  ), '[]'::jsonb) AS stock_by_location
           FROM products p
           JOIN product_variants v ON v.organization_id = p.organization_id
             AND v.store_id = p.store_id AND v.product_id = p.id
           WHERE p.organization_id = $1 AND p.store_id = $2
             AND p.status = 'active' AND p.public_published = true
             AND v.active = true
           ORDER BY p.name, v.id`,
          [organizationId, storeId]
        ),
      ]);

      return {
        store: store.rows[0],
        locations: locations.rows,
        products: products.rows,
      };
    });

    return NextResponse.json({
      ...result,
      store: result.store
        ? { ...result.store, description: result.store.description ? sanitizeRichTextHtml(result.store.description) : null }
        : result.store,
      products: result.products.map((product) => ({
        ...product,
        description: product.description ? sanitizeRichTextHtml(product.description) : null,
      })),
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[public storefront GET] request failed:", error);
    return fail(500, "We could not load this public store.");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  try {
    const storefront = await findStorefront(slug);
    if (!storefront.rowCount) return fail(404, "This public store could not be found.");

    const organizationId = Number(storefront.rows[0].organization_id);
    const storeId = Number(storefront.rows[0].store_id);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail(400, "Enter valid checkout details.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return fail(400, "Enter valid checkout details.");
    }
    const value = body as Record<string, unknown>;
    const name = typeof value.name === "string" ? value.name.trim() : "";
    const email = typeof value.email === "string" ? value.email.trim() : "";
    const phone = typeof value.phone === "string" ? value.phone.trim() : "";
    const deliveryInstructions =
      typeof value.deliveryInstructions === "string" ? value.deliveryInstructions.trim() : "";
    const locationId = safePositive(value.locationId);
    const items = Array.isArray(value.items) ? value.items : [];
    if (!name || name.length > 120 || email.length > 255 || phone.length > 40 ||
        deliveryInstructions.length > 500 || !locationId || items.length < 1 || items.length > 100) {
      return fail(400, "Enter your name, choose a location, and add at least one item.");
    }

    const parsedItems: Array<{ variantId: number; quantity: number }> = [];
    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return fail(400, "Choose valid store items.");
      }
      const candidate = item as Record<string, unknown>;
      const variantId = safePositive(candidate.variantId);
      const quantity = safeQuantity(candidate.quantity);
      if (!variantId || !quantity) return fail(400, "Enter valid item quantities.");
      parsedItems.push({ variantId, quantity });
    }

    const result = await saasTransaction(async () => {
      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [String(organizationId)]);
        const location = await saasQuery(
          `SELECT l.id FROM store_locations l
           JOIN storefronts fs ON fs.organization_id = l.organization_id AND fs.store_id = l.store_id
           WHERE l.organization_id = $1 AND l.store_id = $2 AND l.id = $3
             AND fs.published = true AND fs.public_enabled = true
             AND COALESCE(fs.settings->'locationIds', '[]'::jsonb) @> to_jsonb(l.id)`,
          [organizationId, storeId, locationId]
        );
        if (!location.rowCount) return fail(400, "Choose an available public store location.");

        const variantIds = [...new Set(parsedItems.map((item) => item.variantId))];
        const variants = await saasQuery<{
          id: string;
          product_name: string;
          options: Record<string, string>;
          price: string;
          cost: string;
          currency: string;
          quantity: string;
        }>(
          `SELECT v.id, p.name AS product_name, v.options, v.price, v.cost, v.currency,
                  COALESCE(ib.quantity, 0) AS quantity
           FROM product_variants v
           JOIN products p ON p.organization_id = v.organization_id
             AND p.store_id = v.store_id AND p.id = v.product_id
           LEFT JOIN inventory_balances ib ON ib.organization_id = v.organization_id
             AND ib.store_id = v.store_id AND ib.location_id = $3 AND ib.variant_id = v.id
           WHERE v.organization_id = $1 AND v.store_id = $2
             AND v.id = ANY($4::bigint[]) AND v.active = true
             AND p.status = 'active' AND p.public_published = true
           FOR UPDATE OF v, ib`,
          [organizationId, storeId, locationId, variantIds]
        );
        if (variants.rowCount !== variantIds.length) {
          return fail(409, "One or more items are no longer available.");
        }

        let subtotal = 0;
        const quantityByVariant = new Map<number, number>();
        for (const item of parsedItems) {
          const quantityKey = quantityByVariant.get(item.variantId) ?? 0;
          quantityByVariant.set(item.variantId, quantityKey + item.quantity);
        }
        const orderLines: Array<{
          variant: (typeof variants.rows)[number];
          quantity: number;
          lineTotal: number;
        }> = [];
        for (const [variantId, quantity] of quantityByVariant) {
          const variant = variants.rows.find((row) => Number(row.id) === variantId);
          if (!variant) return fail(409, "One or more items are no longer available.");
          if (Number(variant.quantity) < quantity) {
            return fail(409, "One or more items do not have enough stock at this location.");
          }
          const lineTotal = quantity * Number(variant.price);
          subtotal += lineTotal;
          orderLines.push({ variant, quantity, lineTotal });
        }

        const currency = variants.rows[0].currency;
        const customer = await saasQuery<{ id: string }>(
          `INSERT INTO customers(organization_id, store_id, email, name, phone)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [organizationId, storeId, email || null, name, phone || null]
        );
        const orderNumber = `WS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const order = await saasQuery<{ id: string }>(
          `INSERT INTO orders(
             organization_id, store_id, location_id, customer_id, order_number,
             source, status, currency, subtotal, tax_total, total, notes
           ) VALUES ($1, $2, $3, $4, $5, 'storefront', 'pending', $6, $7, 0, $7, $8)
           RETURNING id`,
          [
            organizationId,
            storeId,
            locationId,
            Number(customer.rows[0].id),
            orderNumber,
            currency,
            subtotal,
            deliveryInstructions ? `Delivery instructions: ${deliveryInstructions}` : null,
          ]
        );

        for (const line of orderLines) {
          const variantId = Number(line.variant.id);
          await saasQuery(
            `INSERT INTO order_items(
               organization_id, store_id, order_id, variant_id, product_name,
               variant_options, quantity, unit_price, line_total
             ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
            [
              organizationId, storeId, Number(order.rows[0].id), variantId,
              line.variant.product_name, JSON.stringify(line.variant.options),
              line.quantity, Number(line.variant.price), line.lineTotal,
            ]
          );
          await saasQuery(
            `INSERT INTO inventory_balances(
               organization_id, store_id, location_id, variant_id, quantity
             ) VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (organization_id, store_id, location_id, variant_id)
             DO UPDATE SET quantity = inventory_balances.quantity - EXCLUDED.quantity,
                           updated_at = now()
             WHERE inventory_balances.quantity - EXCLUDED.quantity >= 0`,
            [organizationId, storeId, locationId, variantId, line.quantity]
          );
          await saasQuery(
            `INSERT INTO inventory_movements(
               organization_id, store_id, location_id, variant_id, actor_user_id,
               movement_type, quantity_delta, unit_cost, reference_type
             ) VALUES ($1, $2, $3, $4, NULL, 'sale', $5, $6, 'public_store_order')`,
            [organizationId, storeId, locationId, variantId, -line.quantity, Number(line.variant.cost)]
          );
        }

        return NextResponse.json({
          message: "Order placed.",
          orderNumber,
          total: subtotal,
          currency,
        }, { headers: { "cache-control": "no-store" }         });
    });
    return result;
  } catch (error) {
    console.error("[public storefront POST] request failed:", error);
    return fail(500, "We could not place this order.");
  }
}
