import { NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import {
  saasQuery,
  saasTransaction,
  withSaasTenant,
} from "@/lib/saas-db";
import { sanitizeRichTextHtml } from "@/lib/rich-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonObject = Record<string, unknown>;

const fail = (status: number, error: string) =>
  NextResponse.json(
    { error },
    { status, headers: { "cache-control": "no-store" } }
  );

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function numericValue(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function pgErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    return typeof error.code === "string" ? error.code : undefined;
  }
  return undefined;
}

function pgConstraint(error: unknown): string | undefined {
  if (error && typeof error === "object" && "constraint" in error) {
    return typeof error.constraint === "string" ? error.constraint : undefined;
  }
  return undefined;
}

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    const requestedStore = new URL(request.url).searchParams.get("storeId");
    const storeId = requestedStore === null
      ? user.stores[0]?.id
      : Number(requestedStore);
    if (
      !Number.isSafeInteger(storeId) ||
      storeId! < 1 ||
      !user.stores.some((store) => store.id === storeId)
    ) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "catalog.read", storeId!) && !hasSaasPermission(user, "stores.manage", storeId!)) {
      return fail(403, "You do not have permission to view this store’s catalog.");
    }

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const store = await saasQuery<{
        id: string;
        name: string;
        business_category: string;
        category_name: string;
        default_currency: string;
      }>(
        `SELECT id, name, business_category,
                COALESCE(category_name, 'Other') AS category_name, default_currency
         FROM stores WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
        [user.organization.id, storeId]
      );
      if (!store.rowCount) return null;
      const imageTable = await saasQuery<{ available: boolean }>(
        "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
      );
      const productImagesSelect = imageTable.rows[0].available
        ? `COALESCE((
             SELECT jsonb_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
             FROM product_images pi
             WHERE pi.organization_id = p.organization_id
               AND pi.store_id = p.store_id AND pi.product_id = p.id
           ), '[]'::jsonb) AS product_images`
        : "'[]'::jsonb AS product_images";

      const [products, locations, limits, barcodePlan, productCategories, brandOptions] = await Promise.all([
        saasQuery(
          `SELECT p.id AS product_id, p.name, p.description, p.brand,
                  p.category_name, p.status, p.public_published,
                  p.public_slug, p.public_description, p.seo_title,
                  p.seo_description, p.featured_image_url,
                  ${productImagesSelect},
                  p.created_at, v.id AS variant_id, v.sku,
                  CASE WHEN EXISTS (
                    SELECT 1 FROM subscriptions s
                    JOIN plan_features pf ON pf.plan_id = s.plan_id
                    WHERE s.organization_id = p.organization_id
                      AND s.status IN ('trialing', 'active')
                      AND pf.feature_key = 'barcode_scanning' AND pf.enabled = true
                  ) THEN v.barcode ELSE NULL END AS barcode,
                  v.options,
                  v.price, v.cost, v.currency,
                  jsonb_strip_nulls(jsonb_build_object(
                    'department', COALESCE(gr.department, hp.department),
                    'unitOfMeasure', COALESCE(gr.unit_of_measure, op.unit_of_measure),
                    'reorderLevel', gr.reorder_level,
                    'fit', ap.fit, 'material', ap.material, 'season', ap.season,
                    'manufacturer', COALESCE(ep.manufacturer, mp.manufacturer, ph.manufacturer),
                    'modelNumber', ep.model_number,
                    'model', mp.model, 'deviceType', mp.device_type,
                    'itemCondition', mp.item_condition, 'mobileWarrantyMonths', mp.warranty_months,
                    'warrantyMonths', ep.warranty_months,
                    'activeIngredient', ph.active_ingredient, 'dosageForm', ph.dosage_form,
                    'strength', ph.strength, 'prescriptionRequired', ph.prescription_required,
                    'serviceType', hp.service_type, 'capacity', hp.capacity, 'nightlyRate', hp.nightly_rate,
                    'productType', op.product_type
                  )) AS category_details,
                  COALESCE(SUM(ib.quantity), 0) AS stock_quantity,
                  COALESCE(
                    jsonb_agg(
                      jsonb_build_object(
                        'locationId', ib.location_id,
                        'locationName', sl.name,
                        'quantity', ib.quantity
                      )
                    ) FILTER (WHERE ib.location_id IS NOT NULL),
                    '[]'::jsonb
                  ) AS stock_by_location
           FROM products p
           JOIN product_variants v
             ON v.organization_id = p.organization_id
            AND v.store_id = p.store_id
            AND v.product_id = p.id
           LEFT JOIN inventory_balances ib
             ON ib.organization_id = v.organization_id
            AND ib.store_id = v.store_id
            AND ib.variant_id = v.id
           LEFT JOIN store_locations sl
             ON sl.organization_id = ib.organization_id
            AND sl.store_id = ib.store_id
            AND sl.id = ib.location_id
           LEFT JOIN general_retail_product_details gr
             ON gr.organization_id = p.organization_id AND gr.store_id = p.store_id AND gr.product_id = p.id
           LEFT JOIN apparel_product_details ap
             ON ap.organization_id = p.organization_id AND ap.store_id = p.store_id AND ap.product_id = p.id
           LEFT JOIN electronics_product_details ep
             ON ep.organization_id = p.organization_id AND ep.store_id = p.store_id AND ep.product_id = p.id
           LEFT JOIN mobile_product_details mp
             ON mp.organization_id = p.organization_id AND mp.store_id = p.store_id AND mp.product_id = p.id
           LEFT JOIN pharmacy_product_details ph
             ON ph.organization_id = p.organization_id AND ph.store_id = p.store_id AND ph.product_id = p.id
           LEFT JOIN hotel_product_details hp
             ON hp.organization_id = p.organization_id AND hp.store_id = p.store_id AND hp.product_id = p.id
           LEFT JOIN other_product_details op
             ON op.organization_id = p.organization_id AND op.store_id = p.store_id AND op.product_id = p.id
           WHERE p.organization_id = $1 AND p.store_id = $2
             AND p.status = 'active' AND v.active = true
           GROUP BY p.id, p.category_name, p.public_published, p.public_slug,
                    p.public_description, p.seo_title, p.seo_description,
                    p.featured_image_url, v.id,
                    gr.department, gr.unit_of_measure, gr.reorder_level,
                    ap.fit, ap.material, ap.season,
                    ep.manufacturer, ep.model_number, ep.warranty_months,
                    mp.manufacturer, mp.model, mp.device_type, mp.item_condition, mp.warranty_months,
                    ph.manufacturer, ph.active_ingredient, ph.dosage_form, ph.strength, ph.prescription_required,
                    hp.department, hp.service_type, hp.capacity, hp.nightly_rate,
                    op.unit_of_measure, op.product_type
           ORDER BY p.created_at DESC, v.id`,
          [user.organization.id, storeId]
        ),
        saasQuery(
          `SELECT id, name, country_code, city, is_default
           FROM store_locations
           WHERE organization_id = $1 AND store_id = $2
           ORDER BY is_default DESC, name`,
          [user.organization.id, storeId]
        ),
        saasQuery<{ limit_value: string | null; enabled: boolean }>(
          `SELECT pf.limit_value, pf.enabled
           FROM subscriptions s
           JOIN plan_features pf ON pf.plan_id = s.plan_id
           WHERE s.organization_id = $1 AND pf.feature_key = 'products'
             AND s.status IN ('trialing', 'active')`,
          [user.organization.id]
        ),
        saasQuery<{ enabled: boolean }>(
          `SELECT pf.enabled
           FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
           WHERE s.organization_id = $1 AND pf.feature_key = 'barcode_scanning'
             AND s.status IN ('trialing', 'active')`,
          [user.organization.id]
        ),
        saasQuery<{ name: string }>(
          `SELECT name FROM product_categories
           WHERE organization_id = $1 AND store_id = $2
           ORDER BY name`,
          [user.organization.id, storeId]
        ),
        saasQuery<{ brand: string }>(
          `SELECT DISTINCT brand FROM products
           WHERE organization_id = $1 AND store_id = $2 AND brand IS NOT NULL
           ORDER BY brand`,
          [user.organization.id, storeId]
        ),
      ]);

      return {
        store: store.rows[0],
        products: products.rows,
        locations: locations.rows,
        productCategories: productCategories.rows.map((row) => row.name),
        brandOptions: brandOptions.rows.map((row) => row.brand),
        barcodeScanningEnabled: barcodePlan.rows[0]?.enabled === true,
        productLimit: limits.rows[0]
          ? limits.rows[0].enabled
            ? limits.rows[0].limit_value === null ? null : Number(limits.rows[0].limit_value)
            : 0
          : null,
        productCount: await saasQuery<{ count: string }>(
          "SELECT count(*) AS count FROM products WHERE organization_id = $1 AND store_id = $2",
          [user.organization.id, storeId]
        ).then((count) => Number(count.rows[0].count)),
      };
    });

    if (!result) return fail(404, "Store not found.");
    return NextResponse.json(result, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("[saas catalog GET] request failed:", error);
    return fail(500, "We could not load your store catalog.");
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
      return fail(400, "Enter valid product details.");
    }
    if (!isObject(value)) return fail(400, "Enter valid product details.");

    const storeId = numericValue(value.storeId);
    if (!Number.isSafeInteger(storeId) || !user.stores.some((store) => store.id === storeId)) {
      return fail(403, "Choose one of your active stores.");
    }
    if (!hasSaasPermission(user, "catalog.manage", storeId!) && !hasSaasPermission(user, "stores.manage", storeId!)) {
      return fail(403, "You do not have permission to manage products in this store.");
    }
    if (value.action === "product.image.update") {
      const productId = numericValue(value.productId);
      const featuredImageUrl = typeof value.featuredImageUrl === "string"
        ? value.featuredImageUrl.trim().slice(0, 1000)
        : "";
      if (!Number.isSafeInteger(productId) || productId! < 1) {
        return fail(400, "Choose a valid product.");
      }
      if (!/^https:\/\//.test(featuredImageUrl)) {
        return fail(400, "Enter a valid HTTPS product image URL.");
      }
      if (!hasSaasPermission(user, "catalog.manage", storeId!)) {
        return fail(403, "You do not have permission to manage product images.");
      }
      return await withSaasTenant(user.organization.id, user.id, async () => {
        const updated = await saasQuery(
          `UPDATE products
           SET featured_image_url = $3, updated_at = now()
           WHERE organization_id = $1 AND store_id = $2 AND id = $4`,
          [user.organization.id, storeId, featuredImageUrl, productId]
        );
        if (!updated.rowCount) return fail(404, "Product not found.");
        return NextResponse.json(
          { message: "Product image updated.", featuredImageUrl },
          { headers: { "cache-control": "no-store" } }
        );
      });
    }

    if (value.action === "product.public.batch") {
      const publicPublished = value.publicPublished === true;
      return await withSaasTenant(user.organization.id, user.id, async () => {
        if (publicPublished) {
          await saasQuery(
            `UPDATE products
             SET public_published = true,
                 public_slug = COALESCE(NULLIF(public_slug, ''), LOWER(REGEXP_REPLACE(name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || id),
                 updated_at = now()
             WHERE organization_id = $1 AND store_id = $2`,
            [user.organization.id, storeId]
          );
        } else {
          await saasQuery(
            `UPDATE products
             SET public_published = false, updated_at = now()
             WHERE organization_id = $1 AND store_id = $2`,
            [user.organization.id, storeId]
          );
        }
        return NextResponse.json(
          { message: publicPublished ? "All products are now public." : "All products are now private." },
          { headers: { "cache-control": "no-store" } }
        );
      });
    }
    if (value.action === "product.public.update") {
      const productId = numericValue(value.productId);
      if (!Number.isSafeInteger(productId) || productId! < 1) {
        return fail(400, "Choose a valid product.");
      }
      const publicPublished = value.publicPublished === true;
      const publicDescription = typeof value.publicDescription === "string"
        ? sanitizeRichTextHtml(value.publicDescription.trim().slice(0, 100000)) : null;
      let publicSlug = typeof value.publicSlug === "string"
        ? value.publicSlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120)
        : "";
      const seoTitle = typeof value.seoTitle === "string"
        ? value.seoTitle.trim().slice(0, 70) : null;
      const seoDescription = typeof value.seoDescription === "string"
        ? value.seoDescription.trim().slice(0, 160) : null;
      const featuredImageUrl = typeof value.featuredImageUrl === "string"
        ? value.featuredImageUrl.trim().slice(0, 1000) : null;
      if (publicPublished && !publicSlug) {
        const prod = await saasQuery<{ name: string }>(
          `SELECT name FROM products WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
          [user.organization.id, storeId, productId]
        );
        const baseName = prod.rows[0]?.name || "item";
        publicSlug = baseName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100) + "-" + productId;
      }
      return await withSaasTenant(user.organization.id, user.id, async () => {
        const updated = await saasQuery(
          `UPDATE products
           SET public_published = $3, public_slug = $4, public_description = $5,
               seo_title = $6, seo_description = $7, featured_image_url = $8,
               updated_at = now()
           WHERE organization_id = $1 AND store_id = $2 AND id = $9`,
          [
            user.organization.id, storeId, publicPublished,
            publicPublished ? publicSlug : null, publicDescription,
            seoTitle, seoDescription, featuredImageUrl, productId,
          ]
        );
        if (!updated.rowCount) return fail(404, "Product not found.");
        return NextResponse.json(
          { message: "Public product settings saved.", publicSlug },
          { headers: { "cache-control": "no-store" } }
        );
      });
    }
    if (value.action === "product.details.update") {
      const productId = numericValue(value.productId);
      const name = typeof value.name === "string" ? value.name.trim() : "";
      const brand = typeof value.brand === "string" ? value.brand.trim() : "";
      const categoryName = typeof value.categoryName === "string" ? value.categoryName.trim() : "";
      if (!Number.isSafeInteger(productId) || productId! < 1 ||
          !name || name.length > 255 || brand.length > 160 || categoryName.length > 120 ||
          !Array.isArray(value.variants) || value.variants.length < 1 || value.variants.length > 100) {
        return fail(400, "Enter a product name, valid brand and category, and its variant details.");
      }
      const hasImageUrls = value.imageUrls !== undefined;
      if (hasImageUrls && (!Array.isArray(value.imageUrls) || value.imageUrls.length > 10 ||
          value.imageUrls.some((image) =>
            typeof image !== "string" || image.length > 1000 || !image.startsWith("https://")
          ))) {
        return fail(400, "Add up to 10 valid HTTPS product image URLs.");
      }
      const imageUrls = hasImageUrls ? value.imageUrls as string[] : [];
      const variants: Array<{ id: number; sku: string; price: number; cost: number }> = [];
      const seenVariantIds = new Set<number>();
      for (const candidate of value.variants) {
        if (!isObject(candidate)) return fail(400, "Enter valid product variant details.");
        const variantId = numericValue(candidate.variantId);
        const sku = typeof candidate.sku === "string" ? candidate.sku.trim() : "";
        const price = numericValue(candidate.price);
        const cost = numericValue(candidate.cost);
        if (!Number.isSafeInteger(variantId) || variantId! < 1 || seenVariantIds.has(variantId!) ||
            sku.length > 128 || price === null || price < 0 || cost === null || cost < 0) {
          return fail(400, "Each variant needs a unique ID, valid SKU, and non-negative price and cost.");
        }
        seenVariantIds.add(variantId!);
        variants.push({ id: variantId!, sku, price, cost });
      }
      try {
        return await withSaasTenant(user.organization.id, user.id, () =>
          saasTransaction(async () => {
            const imageTable = hasImageUrls
              ? await saasQuery<{ available: boolean }>(
                  "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
                )
              : null;
            const storesMultipleImages = imageTable?.rows[0]?.available ?? false;
            if (hasImageUrls && !storesMultipleImages && imageUrls.length > 1) {
              return fail(503, "Multiple product images need database migration 0011. Apply the migration, then save the images again.");
            }
            const updated = await saasQuery(
              `UPDATE products
               SET name = $4, brand = $5, category_name = NULLIF($6, ''),
                   featured_image_url = CASE WHEN $7::boolean THEN $8 ELSE featured_image_url END,
                   updated_at = now()
               WHERE organization_id = $1 AND store_id = $2 AND id = $3 AND status = 'active'`,
              [
                user.organization.id,
                storeId,
                productId,
                name,
                brand || null,
                categoryName,
                hasImageUrls,
                imageUrls[0] ?? null,
              ]
            );
            if (!updated.rowCount) return fail(404, "Active product not found.");
            if (hasImageUrls && storesMultipleImages) {
              await saasQuery(
                `DELETE FROM product_images
                 WHERE organization_id = $1 AND store_id = $2 AND product_id = $3`,
                [user.organization.id, storeId, productId]
              );
              for (const [sortOrder, imageUrl] of imageUrls.entries()) {
                await saasQuery(
                  `INSERT INTO product_images(
                     organization_id, store_id, product_id, image_url, sort_order
                   ) VALUES ($1, $2, $3, $4, $5)`,
                  [user.organization.id, storeId, productId, imageUrl, sortOrder]
                );
              }
            }
            for (const variant of variants) {
              const changed = await saasQuery(
                `UPDATE product_variants
                 SET sku = NULLIF($5, ''), price = $6, cost = $7, updated_at = now()
                 WHERE organization_id = $1 AND store_id = $2 AND product_id = $3
                   AND id = $4 AND active = true`,
                [user.organization.id, storeId, productId, variant.id, variant.sku, variant.price, variant.cost]
              );
              if (!changed.rowCount) {
                throw new Error("One or more variants are no longer available for this product.");
              }
            }
            return NextResponse.json(
              { message: "Product details updated." },
              { headers: { "cache-control": "no-store" } }
            );
          })
        );
      } catch (error) {
        if (pgErrorCode(error) === "23505") {
          return fail(409, "That SKU is already in use in this store.");
        }
        throw error;
      }
    }
    if (value.action === "product.archive") {
      const productId = numericValue(value.productId);
      if (!Number.isSafeInteger(productId) || productId! < 1) {
        return fail(400, "Choose a valid product.");
      }
      return await withSaasTenant(user.organization.id, user.id, () =>
        saasTransaction(async () => {
          const archived = await saasQuery(
            `UPDATE products
             SET status = 'archived', public_published = false, updated_at = now()
             WHERE organization_id = $1 AND store_id = $2 AND id = $3 AND status = 'active'`,
            [user.organization.id, storeId, productId]
          );
          if (!archived.rowCount) return fail(404, "Active product not found.");
          await saasQuery(
            `UPDATE product_variants SET active = false, updated_at = now()
             WHERE organization_id = $1 AND store_id = $2 AND product_id = $3`,
            [user.organization.id, storeId, productId]
          );
          return NextResponse.json(
            { message: "Product deleted. Its sales and stock history are preserved." },
            { headers: { "cache-control": "no-store" } }
          );
        })
      );
    }
    if (!hasSaasPermission(user, "inventory.manage", storeId!)) {
      return fail(403, "You do not have permission to receive initial stock in this store.");
    }
    const locationId = numericValue(value.locationId);
    const name = typeof value.name === "string" ? value.name.trim() : "";
    const brand = typeof value.brand === "string" ? value.brand.trim() : "";
    const publicPublished = value.publicPublished === true;
    const publicDescription = typeof value.publicDescription === "string"
      ? sanitizeRichTextHtml(value.publicDescription.trim().slice(0, 100000)) : null;
    const publicSlug = typeof value.publicSlug === "string"
      ? value.publicSlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120)
      : "";
    const seoTitle = typeof value.seoTitle === "string"
      ? value.seoTitle.trim().slice(0, 70) : null;
    const seoDescription = typeof value.seoDescription === "string"
      ? value.seoDescription.trim().slice(0, 160) : null;
    const featuredImageUrl = typeof value.featuredImageUrl === "string"
      ? value.featuredImageUrl.trim().slice(0, 1000) : null;
    const rawImageUrls = Array.isArray(value.imageUrls) ? value.imageUrls : [];
    if (rawImageUrls.length > 10 || rawImageUrls.some((image) =>
      typeof image !== "string" || image.length > 1000 || !image.startsWith("https://")
    )) {
      return fail(400, "Add up to 10 valid HTTPS product image URLs.");
    }
    const imageUrls = rawImageUrls as string[];
    const productCategoryName = typeof value.categoryName === "string"
      ? value.categoryName.trim() : "";
    const description =
      typeof value.description === "string" ? value.description.trim() : "";
    const rawVariants = Array.isArray(value.variants)
      ? value.variants
      : [{
          sku: value.sku,
          options: value.options,
          price: value.price,
          cost: value.cost,
          quantity: value.quantity,
          locationId: value.locationId,
        }];

    if (
      !Number.isSafeInteger(storeId) ||
      !user.stores.some((store) => store.id === storeId) ||
      !name || name.length > 255 ||
      !productCategoryName || productCategoryName.length > 120 ||
      brand.length > 160 ||
      description.length > 5000 ||
      (publicPublished && !publicSlug) ||
      rawVariants.length < 1 ||
      rawVariants.length > 100
    ) {
      return fail(400, "Enter an item name, category, a product URL when publishing, and between 1 and 100 valid variants.");
    }

    let productImagesAvailable = false;
    if (imageUrls.length) {
      const imageTable = await withSaasTenant(user.organization.id, user.id, () =>
        saasQuery<{ available: boolean }>(
          "SELECT to_regclass('public.product_images') IS NOT NULL AS available"
        )
      );
      productImagesAvailable = Boolean(imageTable.rows[0]?.available);
      if (!productImagesAvailable && imageUrls.length > 1) {
        return fail(503, "Multiple product images need database migration 0011. Apply the migration, then upload the images again.");
      }
    }

    const variants: Array<{
      sku: string;
      barcode: string;
      options: Record<string, string>;
      price: number;
      cost: number;
      quantity: number;
      locationId: number;
    }> = [];
    for (const candidate of rawVariants) {
      if (!isObject(candidate)) {
        return fail(400, "Enter valid product variant details.");
      }
      const variantSku = typeof candidate.sku === "string" ? candidate.sku.trim() : "";
      if (candidate.barcode !== undefined && typeof candidate.barcode !== "string") {
        return fail(400, "Enter a valid barcode.");
      }
      const barcode = typeof candidate.barcode === "string" ? candidate.barcode.trim() : "";
      const variantPrice = numericValue(candidate.price);
      const variantCost = numericValue(candidate.cost);
      const variantQuantity = numericValue(candidate.quantity);
      const variantLocation = numericValue(candidate.locationId ?? locationId);
      const variantOptions: Record<string, string> = {};
      if (candidate.options !== undefined && !isObject(candidate.options)) {
        return fail(400, "Variant options must be a set of named text values.");
      }
      if (isObject(candidate.options)) {
        for (const [key, option] of Object.entries(candidate.options)) {
          if (!key.trim() || key.length > 64 ||
              typeof option !== "string" || option.trim().length > 128) {
            return fail(400, "Product variant options must use short text values.");
          }
          variantOptions[key.trim()] = option.trim();
        }
      }
      if (
        variantSku.length > 128 ||
        barcode.length > 128 ||
        variantPrice === null || variantPrice < 0 ||
        variantCost === null || variantCost < 0 ||
        variantQuantity === null || variantQuantity < 0 ||
        !Number.isInteger(variantQuantity) ||
        !Number.isSafeInteger(variantLocation)
      ) {
        return fail(400, "Each variant needs valid non-negative price, cost, and whole-number stock.");
      }
      variants.push({
        sku: variantSku,
        barcode,
        options: variantOptions,
        price: variantPrice,
        cost: variantCost,
        quantity: variantQuantity,
        locationId: variantLocation!,
      });
    }

    const selectedStore = user.stores.find((store) => store.id === storeId);
    if (!selectedStore) return fail(403, "Choose one of your active stores.");
    const storeRecord = await withSaasTenant(user.organization.id, user.id, async () =>
      saasQuery<{
        business_category: string;
        default_currency: string;
      }>(
        `SELECT business_category, default_currency
         FROM stores
         WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
        [user.organization.id, storeId]
      )
    );
    if (!storeRecord.rowCount) return fail(404, "Store not found.");
    const category = storeRecord.rows[0].business_category;
    const storeCurrency = storeRecord.rows[0].default_currency;

    const categoryData = isObject(value.categoryData) ? value.categoryData : {};
    const warrantyMonthsValue = categoryData.warrantyMonths;
    const warrantyMonths = warrantyMonthsValue === undefined || warrantyMonthsValue === ""
      ? null
      : numericValue(warrantyMonthsValue);
    if (category === "electronics" && warrantyMonthsValue !== undefined &&
        warrantyMonthsValue !== "" &&
        (warrantyMonths === null || !Number.isInteger(warrantyMonths) ||
          warrantyMonths < 0 || warrantyMonths > 1200)) {
      return fail(400, "Warranty must be a whole number of months between 0 and 1200.");
    }
    if (category === "pharmacy") {
      const activeIngredient = typeof categoryData.activeIngredient === "string"
        ? categoryData.activeIngredient.trim() : "";
      const dosageForm = typeof categoryData.dosageForm === "string"
        ? categoryData.dosageForm.trim() : "";
      if (activeIngredient.length > 255 || dosageForm.length > 120) {
        return fail(400, "Enter valid pharmacy product details.");
      }
      if (typeof categoryData.prescriptionRequired !== "boolean") {
        return fail(400, "Choose whether a prescription is required.");
      }
    }
    if (category === "clothing") {
      for (const [label, field, maximum] of [
        ["fit", categoryData.fit, 120],
        ["material", categoryData.material, 160],
        ["season", categoryData.season, 120],
      ] as const) {
        if (field !== undefined && (typeof field !== "string" || field.trim().length > maximum)) {
          return fail(400, `Enter a valid ${label} value.`);
        }
      }
    }
    if (category === "electronics" &&
        categoryData.manufacturer !== undefined &&
        (typeof categoryData.manufacturer !== "string" ||
          categoryData.manufacturer.trim().length > 160)) {
      return fail(400, "Enter a valid manufacturer.");
    }
    const categoryText = (key: string, maximum: number): string | null | undefined => {
      const field = categoryData[key];
      if (field === undefined || field === "") return null;
      if (typeof field !== "string" || field.trim().length > maximum) return undefined;
      return field.trim() || null;
    };
    const categoryFieldLimits: Record<string, Array<[string, number]>> = {
      general_retail: [["department", 120], ["unitOfMeasure", 40]],
      clothing: [],
      electronics: [["manufacturer", 160], ["modelNumber", 120]],
      mobile: [["manufacturer", 160], ["model", 120], ["deviceType", 80]],
      pharmacy: [["activeIngredient", 255], ["dosageForm", 120], ["strength", 80], ["manufacturer", 160]],
      hotel: [["department", 120], ["serviceType", 120]],
      other: [["productType", 120], ["unitOfMeasure", 40]],
    };
    const categoryTextValues: Record<string, string | null> = {};
    for (const [field, maximum] of categoryFieldLimits[category] ?? []) {
      const parsed = categoryText(field, maximum);
      if (parsed === undefined) return fail(400, `Enter a valid ${field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} value.`);
      categoryTextValues[field] = parsed;
    }
    const nonNegativeInteger = (key: string, maximum: number): number | null | undefined => {
      const field = categoryData[key];
      if (field === undefined || field === "") return null;
      const parsed = numericValue(field);
      if (parsed === null || !Number.isInteger(parsed) || parsed < 0 || parsed > maximum) return undefined;
      return parsed;
    };
    const nonNegativeNumber = (key: string): number | null | undefined => {
      const field = categoryData[key];
      if (field === undefined || field === "") return null;
      const parsed = numericValue(field);
      return parsed === null || parsed < 0 || parsed > 1_000_000_000_000
        ? undefined
        : parsed;
    };
    const reorderLevel = category === "general_retail" ? nonNegativeNumber("reorderLevel") : null;
    const capacity = category === "hotel" ? nonNegativeInteger("capacity", 100_000) : null;
    const nightlyRate = category === "hotel" ? nonNegativeNumber("nightlyRate") : null;
    const mobileWarranty = category === "mobile" ? nonNegativeInteger("warrantyMonths", 1200) : null;
    const electronicModel = categoryText("modelNumber", 120);
    if (reorderLevel === undefined || capacity === undefined || capacity === 0 || nightlyRate === undefined ||
        mobileWarranty === undefined || electronicModel === undefined) {
      return fail(400, "Enter valid non-negative category-specific product values.");
    }
    const itemCondition = categoryData.itemCondition === undefined || categoryData.itemCondition === ""
      ? null
      : categoryData.itemCondition;
    if (category === "mobile" && itemCondition !== null &&
        !["new", "used", "refurbished"].includes(String(itemCondition))) {
      return fail(400, "Choose a valid mobile device condition.");
    }
    if (category === "pharmacy" && categoryData.prescriptionRequired !== undefined &&
        typeof categoryData.prescriptionRequired !== "boolean") {
      return fail(400, "Choose whether a prescription is required.");
    }

    return await withSaasTenant(user.organization.id, user.id, async () => {
      const locations = await saasQuery(
        `SELECT id FROM store_locations
         WHERE organization_id = $1 AND store_id = $2 AND id = ANY($3::bigint[])`,
        [user.organization.id, storeId, [...new Set(variants.map((variant) => variant.locationId))]]
      );
      if (locations.rowCount !== new Set(variants.map((variant) => variant.locationId)).size) {
        return fail(400, "Choose a location in this store for every variant.");
      }

      const plan = await saasQuery<{
        status: string;
        limit_value: string | null;
        enabled: boolean;
        barcode_scanning: boolean;
      }>(
        `SELECT s.status, pf.limit_value, pf.enabled,
                COALESCE((SELECT scan.enabled FROM plan_features scan
                  WHERE scan.plan_id = s.plan_id AND scan.feature_key = 'barcode_scanning'), false) AS barcode_scanning
         FROM subscriptions s
         JOIN plan_features pf ON pf.plan_id = s.plan_id
         WHERE s.organization_id = $1 AND pf.feature_key = 'products'`,
        [user.organization.id]
      );
      if (!plan.rowCount || !["trialing", "active"].includes(plan.rows[0].status)) {
        return fail(402, "An active plan or trial is required to add products.");
      }
      if (!plan.rows[0].enabled) {
        return fail(402, "Your current plan does not include product catalog access.");
      }
      if (variants.some((variant) => variant.barcode) && !plan.rows[0].barcode_scanning) {
        return fail(402, "Barcode scanning is not included in your current plan.");
      }
      const productLimit = plan.rows[0].limit_value
        ? Number(plan.rows[0].limit_value)
        : null;
      if (productLimit !== null) {
        await saasQuery(
          "SELECT pg_advisory_xact_lock($1::bigint)",
          [user.organization.id * 1000 + 1]
        );
        const count = await saasQuery<{ count: string }>(
          "SELECT count(*) AS count FROM products WHERE organization_id = $1",
          [user.organization.id]
        );
        if (Number(count.rows[0].count) >= productLimit) {
          return fail(402, "Your plan's product limit has been reached.");
        }
      }

      try {
        return await saasTransaction(async () => {
            const product = await saasQuery<{ id: string }>(
              `INSERT INTO products(
                 organization_id, store_id, name, description, sku, brand, category_name,
                 public_published, public_slug, public_description, seo_title,
                 seo_description, featured_image_url
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
               RETURNING id`,
              [
                user.organization.id,
                storeId,
                name,
                description || null,
                null,
                brand || null,
                productCategoryName,
                publicPublished,
                publicPublished ? publicSlug : null,
                publicDescription,
                seoTitle,
                seoDescription,
                imageUrls[0] ?? featuredImageUrl,
              ]
            );
            const productId = Number(product.rows[0].id);
            if (productImagesAvailable) {
              for (const [sortOrder, imageUrl] of imageUrls.entries()) {
                await saasQuery(
                  `INSERT INTO product_images(
                     organization_id, store_id, product_id, image_url, sort_order
                   ) VALUES ($1, $2, $3, $4, $5)`,
                  [user.organization.id, storeId, productId, imageUrl, sortOrder]
                );
              }
            }
            await saasQuery(
              `INSERT INTO product_categories(organization_id, store_id, name)
               VALUES ($1, $2, $3)
               ON CONFLICT (organization_id, store_id, name) DO NOTHING`,
              [user.organization.id, storeId, productCategoryName]
            );
            const createdVariants: Array<{ id: number; sku: string | null; options: Record<string, string> }> = [];
            for (const variant of variants) {
              const insertedVariant = await saasQuery<{ id: string }>(
                `INSERT INTO product_variants(
                     organization_id, store_id, product_id, sku, barcode, options, cost, price, currency
                   ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)
                 RETURNING id`,
                [
                  user.organization.id,
                  storeId,
                  productId,
                  variant.sku || null,
                  variant.barcode || null,
                  JSON.stringify(variant.options),
                  variant.cost,
                  variant.price,
                  storeCurrency,
                ]
              );
              const variantId = Number(insertedVariant.rows[0].id);
              const generatedSku = variant.sku || `SKU-${variantId}`;
              if (!variant.sku) {
                await saasQuery(
                  `UPDATE product_variants SET sku = $4
                   WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
                  [user.organization.id, storeId, variantId, generatedSku]
                );
              }
              createdVariants.push({
                id: variantId,
                sku: generatedSku,
                options: variant.options,
              });
              await saasQuery(
                `INSERT INTO inventory_balances(
                   organization_id, store_id, location_id, variant_id, quantity
                 ) VALUES ($1, $2, $3, $4, $5)`,
                [
                  user.organization.id,
                  storeId,
                  variant.locationId,
                  variantId,
                  variant.quantity,
                ]
              );
              if (variant.quantity > 0) {
              await saasQuery(
                `INSERT INTO inventory_movements(
                   organization_id, store_id, location_id, variant_id, actor_user_id,
                   movement_type, quantity_delta, unit_cost, reference_type
                 ) VALUES ($1, $2, $3, $4, $5, 'receipt', $6, $7, 'initial_stock')`,
                [
                  user.organization.id,
                  storeId,
                  variant.locationId,
                  variantId,
                  user.id,
                  variant.quantity,
                  variant.cost,
                ]
              );
              }
            }

            if (category === "clothing") {
              const { fit, material, season } = categoryData;
              await saasQuery(
                `INSERT INTO apparel_product_details(
                   organization_id, store_id, product_id, fit, material, season
                 ) VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                  user.organization.id,
                  storeId,
                  productId,
                  typeof fit === "string" ? fit.trim() || null : null,
                  typeof material === "string" ? material.trim() || null : null,
                  typeof season === "string" ? season.trim() || null : null,
                ]
              );
            } else if (category === "electronics") {
              const manufacturer = typeof categoryData.manufacturer === "string"
                ? categoryData.manufacturer.trim() : "";
              await saasQuery(
                `INSERT INTO electronics_product_details(
                   organization_id, store_id, product_id, warranty_months, manufacturer, model_number
                 ) VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                  user.organization.id,
                  storeId,
                  productId,
                  warrantyMonths,
                  manufacturer || null,
                  categoryTextValues.modelNumber,
                ]
              );
            } else if (category === "pharmacy") {
              await saasQuery(
                `INSERT INTO pharmacy_product_details(
                   organization_id, store_id, product_id, active_ingredient,
                   dosage_form, prescription_required, strength, manufacturer
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                  user.organization.id,
                  storeId,
                  productId,
                  typeof categoryData.activeIngredient === "string"
                    ? categoryData.activeIngredient.trim() || null : null,
                  typeof categoryData.dosageForm === "string"
                    ? categoryData.dosageForm.trim() || null : null,
                  categoryData.prescriptionRequired,
                  categoryTextValues.strength,
                  categoryTextValues.manufacturer,
                ]
              );
            } else if (category === "general_retail") {
              await saasQuery(
                `INSERT INTO general_retail_product_details(
                   organization_id, store_id, product_id, department, unit_of_measure, reorder_level
                 ) VALUES ($1, $2, $3, $4, $5, $6)`,
                [user.organization.id, storeId, productId, categoryTextValues.department,
                  categoryTextValues.unitOfMeasure, reorderLevel]
              );
            } else if (category === "mobile") {
              await saasQuery(
                `INSERT INTO mobile_product_details(
                   organization_id, store_id, product_id, manufacturer, model, device_type,
                   item_condition, warranty_months
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [user.organization.id, storeId, productId, categoryTextValues.manufacturer,
                  categoryTextValues.model, categoryTextValues.deviceType,
                  itemCondition, mobileWarranty]
              );
            } else if (category === "hotel") {
              await saasQuery(
                `INSERT INTO hotel_product_details(
                   organization_id, store_id, product_id, department, service_type, capacity, nightly_rate
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [user.organization.id, storeId, productId, categoryTextValues.department,
                  categoryTextValues.serviceType, capacity, nightlyRate]
              );
            } else {
              await saasQuery(
                `INSERT INTO other_product_details(
                   organization_id, store_id, product_id, product_type, unit_of_measure
                 ) VALUES ($1, $2, $3, $4, $5)`,
                [user.organization.id, storeId, productId, categoryTextValues.productType,
                  categoryTextValues.unitOfMeasure]
              );
            }

            return NextResponse.json(
              { message: "Product added.", productId, variants: createdVariants },
              { status: 201, headers: { "cache-control": "no-store" } }
            );
        });
      } catch (error) {
        if (pgErrorCode(error) === "23505") {
          const constraint = pgConstraint(error);
          if (constraint === "products_store_sku_uq" || constraint === "product_variants_sku_uq") {
            return fail(409, "That SKU is already in use in this store.");
          }
          if (constraint === "product_variants_store_barcode_uq") {
            return fail(409, "That barcode is already assigned to another variant in this store.");
          }
        }
        throw error;
      }
    });
  } catch (error) {
    console.error("[saas catalog POST] request failed:", error);
    return fail(500, "We could not save this product.");
  }
}
