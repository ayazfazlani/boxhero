const fs = require("fs");
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:Awais123@localhost:5432/saas_db",
});

const dumpFilePath = "/home/ayaz/.gemini/antigravity/brain/473cfbad-99ef-46a6-a938-a10c9cb320b1/.user_uploaded/media_1795684189053_f7c3f302.txt";

function parseSqlInserts(content, tableName) {
  const marker = "INSERT INTO `" + tableName + "` VALUES";
  const startIdx = content.indexOf(marker);
  if (startIdx === -1) return [];
  const endIdx = content.indexOf(";\n", startIdx);
  const text = content.slice(startIdx + marker.length, endIdx).trim();

  const rows = [];
  let inRow = false;
  let inString = false;
  let escape = false;
  let currentVal = "";
  let currentRow = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!inRow) {
      if (ch === "(") {
        inRow = true;
        currentRow = [];
        currentVal = "";
        inString = false;
        escape = false;
      }
      continue;
    }

    if (escape) {
      if (ch === "n") currentVal += "\n";
      else if (ch === "r") currentVal += "\r";
      else if (ch === "t") currentVal += "\t";
      else currentVal += ch;
      escape = false;
      continue;
    }

    if (ch === "\\") {
      escape = true;
      continue;
    }

    if (ch === "\x27") {
      inString = !inString;
      continue;
    }

    if (!inString) {
      if (ch === ",") {
        const val = currentVal.trim();
        currentRow.push(val === "NULL" ? null : val);
        currentVal = "";
        continue;
      }
      if (ch === ")") {
        const val = currentVal.trim();
        currentRow.push(val === "NULL" ? null : val);
        rows.push(currentRow);
        inRow = false;
        currentRow = [];
        currentVal = "";
        continue;
      }
    }

    currentVal += ch;
  }
  return rows;
}

function cleanSlug(str) {
  if (!str) return "item";
  return str.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "item";
}

function mapIndustryCategory(type) {
  const lower = (type || "").toLowerCase().trim();
  if (lower.includes("cloth") || lower.includes("fashion") || lower.includes("boutique")) return "clothing";
  if (lower.includes("elect")) return "electronics";
  if (lower.includes("mobile") || lower.includes("phone")) return "mobile";
  if (lower.includes("pharm") || lower.includes("med")) return "pharmacy";
  if (lower.includes("hotel") || lower.includes("hospitality")) return "hotel";
  return "general_retail";
}

async function migrate() {
  console.log("Reading MariaDB dump file...");
  const content = fs.readFileSync(dumpFilePath, "utf8");

  const rawUsers = parseSqlInserts(content, "users");
  const rawTenants = parseSqlInserts(content, "tenants");
  const rawStores = parseSqlInserts(content, "stores");
  const rawCategories = parseSqlInserts(content, "categories");
  const rawItems = parseSqlInserts(content, "items");

  console.log(`Parsed: ${rawUsers.length} users, ${rawTenants.length} tenants, ${rawStores.length} stores, ${rawCategories.length} categories, ${rawItems.length} items`);

  const categoryMap = new Map();
  for (const c of rawCategories) {
    categoryMap.set(String(c[0]), c[3]);
  }

  // 1. Migrate Users
  console.log("\n--- Migrating Users ---");
  const userMap = new Map(); // rawId -> pgId
  for (const u of rawUsers) {
    const rawId = String(u[0]);
    const name = u[2] || "User";
    const email = (u[3] || "").toLowerCase().trim();
    const verifiedAt = u[5] || u[8] || new Date().toISOString();
    const password = u[6];
    const isSuperAdmin = u[16] === "1" || u[16] === 1;

    if (!email) continue;

    // Check if user already exists
    const existing = await pool.query("SELECT id FROM users WHERE lower(email) = $1", [email]);
    let userId;
    if (existing.rowCount > 0) {
      userId = Number(existing.rows[0].id);
      console.log(`User already exists: ${email} -> ID ${userId}`);
    } else {
      const res = await pool.query(
        `INSERT INTO users (name, email, password, email_verified_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()), COALESCE($6::timestamptz, now()))
         RETURNING id`,
        [name, email, password, verifiedAt, u[8], u[9]]
      );
      userId = Number(res.rows[0].id);
      console.log(`Created user: ${email} -> ID ${userId}`);
    }

    userMap.set(rawId, userId);

    if (isSuperAdmin) {
      await pool.query(
        `INSERT INTO platform_admins (user_id) VALUES ($1)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );
    }
  }

  // 2. Migrate Tenants -> Organizations
  console.log("\n--- Migrating Tenants -> Organizations ---");
  const tenantMap = new Map(); // tenantUUID -> organizationId
  for (const t of rawTenants) {
    const tenantUuid = t[0];
    const name = (t[1] || "Business").trim();
    let slug = cleanSlug(t[3] || name);
    const ownerRawId = t[4];
    const ownerPgId = userMap.get(String(ownerRawId)) || userMap.values().next().value;
    const createdAt = t[8] || new Date().toISOString();
    const updatedAt = t[9] || new Date().toISOString();

    // Check if org with slug exists
    let orgRes = await pool.query("SELECT id FROM organizations WHERE slug = $1", [slug]);
    let orgId;
    if (orgRes.rowCount > 0) {
      orgId = Number(orgRes.rows[0].id);
      console.log(`Organization exists: ${name} (${slug}) -> ID ${orgId}`);
    } else {
      // If slug conflict, make unique
      let attemptSlug = slug;
      let suffix = 2;
      while ((await pool.query("SELECT 1 FROM organizations WHERE slug = $1", [attemptSlug])).rowCount > 0) {
        attemptSlug = `${slug}-${suffix++}`;
      }
      slug = attemptSlug;

      const created = await pool.query(
        `INSERT INTO organizations (owner_user_id, name, slug, business_category, default_currency, timezone, status, created_at, updated_at)
         VALUES ($1, $2, $3, 'general_retail', 'PKR', 'UTC', 'active', COALESCE($4::timestamptz, now()), COALESCE($5::timestamptz, now()))
         RETURNING id`,
        [ownerPgId, name, slug, createdAt, updatedAt]
      );
      orgId = Number(created.rows[0].id);
      console.log(`Created organization: ${name} (${slug}) -> ID ${orgId}`);
    }

    tenantMap.set(tenantUuid, orgId);

    // Membership for owner
    if (ownerPgId) {
      await pool.query(
        `INSERT INTO organization_memberships (organization_id, user_id, status)
         VALUES ($1, $2, 'active')
         ON CONFLICT (organization_id, user_id) DO NOTHING`,
        [orgId, ownerPgId]
      );
    }

    // Subscription for organization
    const planRes = await pool.query("SELECT id FROM plans WHERE key = 'starter' LIMIT 1");
    const planId = planRes.rows[0]?.id || 1;
    await pool.query(
      `INSERT INTO subscriptions (organization_id, plan_id, status, current_period_end)
       VALUES ($1, $2, 'active', now() + interval '365 days')
       ON CONFLICT (organization_id) DO UPDATE SET status = 'active'`,
      [orgId, planId]
    );
  }

  // Also link any users that had a tenant_id
  for (const u of rawUsers) {
    const rawTenantId = u[17];
    if (rawTenantId && tenantMap.has(rawTenantId)) {
      const orgId = tenantMap.get(rawTenantId);
      const userId = userMap.get(String(u[0]));
      if (orgId && userId) {
        await pool.query(
          `INSERT INTO organization_memberships (organization_id, user_id, status)
           VALUES ($1, $2, 'active')
           ON CONFLICT (organization_id, user_id) DO NOTHING`,
          [orgId, userId]
        );
      }
    }
  }

  // 3. Migrate Stores -> stores, store_locations, storefronts
  console.log("\n--- Migrating Stores ---");
  const storeMap = new Map(); // rawStoreId -> pgStoreId
  const storeLocationMap = new Map(); // pgStoreId -> pgLocationId

  for (const s of rawStores) {
    const rawStoreId = String(s[0]);
    const name = (s[2] || "Store").trim();
    const industryType = s[3];
    let slug = cleanSlug(s[4] || name);
    const logo = s[5];
    const banner = s[6];
    const ownerRawId = s[7];
    const ownerPgId = userMap.get(String(ownerRawId));
    const description = s[8];
    const metaTitle = s[13];
    const metaDescription = s[14];
    const createdAt = s[16] || new Date().toISOString();
    const updatedAt = s[17] || new Date().toISOString();
    const tenantUuid = s[18];
    const address = s[19];
    const city = s[20];
    const area = s[21];
    const country = s[23] || "Pakistan";
    const state = s[24];
    const currency = (s[25] || "PKR").toUpperCase().slice(0, 3);
    const isPublic = s[29] === "1" || s[29] === 1;

    let orgId = tenantMap.get(tenantUuid);
    if (!orgId) {
      console.warn(`Store ${name} has unknown tenant ${tenantUuid}, skipping.`);
      continue;
    }

    const businessCategory = mapIndustryCategory(industryType);

    // Make store slug unique within org
    let storeSlug = slug;
    let sfx = 2;
    while ((await pool.query("SELECT 1 FROM stores WHERE organization_id = $1 AND slug = $2", [orgId, storeSlug])).rowCount > 0) {
      storeSlug = `${slug}-${sfx++}`;
    }

    // Check if store with same name in org exists
    const existingStore = await pool.query(
      "SELECT id FROM stores WHERE organization_id = $1 AND name = $2",
      [orgId, name]
    );

    let storeId;
    if (existingStore.rowCount > 0) {
      storeId = Number(existingStore.rows[0].id);
      console.log(`Store exists: ${name} -> ID ${storeId}`);
    } else {
      const created = await pool.query(
        `INSERT INTO stores (organization_id, name, slug, business_category, category_name, default_currency, status, settings, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'active', '{}'::jsonb, COALESCE($7::timestamptz, now()), COALESCE($8::timestamptz, now()))
         RETURNING id`,
        [orgId, name, storeSlug, businessCategory, industryType || "General", currency, createdAt, updatedAt]
      );
      storeId = Number(created.rows[0].id);
      console.log(`Created store: ${name} (${storeSlug}) -> ID ${storeId}`);
    }

    storeMap.set(rawStoreId, storeId);

    // Location
    let locRes = await pool.query(
      "SELECT id FROM store_locations WHERE organization_id = $1 AND store_id = $2 LIMIT 1",
      [orgId, storeId]
    );
    let locationId;
    if (locRes.rowCount > 0) {
      locationId = Number(locRes.rows[0].id);
    } else {
      const countryCode = country.toLowerCase().includes("pakistan") ? "PK" : "US";
      const locName = city ? `${city} Main Branch` : "Main Location";
      const createdLoc = await pool.query(
        `INSERT INTO store_locations (organization_id, store_id, name, country_code, province, city, area, address_line, timezone, is_default, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'UTC', true, COALESCE($9::timestamptz, now()), COALESCE($10::timestamptz, now()))
         RETURNING id`,
        [orgId, storeId, locName, countryCode, state, city, area, address, createdAt, updatedAt]
      );
      locationId = Number(createdLoc.rows[0].id);
    }
    storeLocationMap.set(storeId, locationId);

    // Storefront
    let storefrontSlug = cleanSlug(s[4] || `${storeSlug}-shop`);
    // Ensure storefront slug is globally unique
    let sfSfx = 2;
    while ((await pool.query("SELECT 1 FROM storefronts WHERE slug = $1 AND store_id != $2", [storefrontSlug, storeId])).rowCount > 0) {
      storefrontSlug = `${cleanSlug(s[4] || storeSlug)}-${sfSfx++}`;
    }

    await pool.query(
      `INSERT INTO storefronts (organization_id, store_id, slug, published, name, description, seo_title, seo_description, logo_url, banner_url, settings, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, COALESCE($12::timestamptz, now()), COALESCE($13::timestamptz, now()))
       ON CONFLICT (store_id) DO UPDATE SET
         slug = EXCLUDED.slug, published = EXCLUDED.published,
         name = EXCLUDED.name, description = EXCLUDED.description,
         seo_title = EXCLUDED.seo_title, seo_description = EXCLUDED.seo_description,
         logo_url = EXCLUDED.logo_url, banner_url = EXCLUDED.banner_url,
         updated_at = now()`,
      [
        orgId, storeId, storefrontSlug, isPublic, name, description,
        metaTitle, metaDescription, logo, banner,
        JSON.stringify({ locationIds: [locationId] }),
        createdAt, updatedAt
      ]
    );

    // Store membership
    if (ownerPgId) {
      await pool.query(
        `INSERT INTO store_memberships (organization_id, store_id, user_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (organization_id, store_id, user_id) DO NOTHING`,
        [orgId, storeId, ownerPgId]
      );
    }
  }

  // 4. Migrate Items -> Products, Product Variants, Inventory Balances
  console.log("\n--- Migrating Items -> Products ---");
  let migratedItems = 0;
  for (const it of rawItems) {
    const rawStoreId = it[2] ? String(it[2]) : null;
    let pgStoreId = rawStoreId ? storeMap.get(rawStoreId) : null;
    const tenantUuid = it[22];
    const orgId = tenantMap.get(tenantUuid);

    if (!orgId) {
      console.warn(`Item ${it[5]} (SKU ${it[4]}) skipped: tenant ${tenantUuid} not mapped.`);
      continue;
    }

    if (!pgStoreId) {
      // Find the first store of this organization
      const storeRes = await pool.query("SELECT id FROM stores WHERE organization_id = $1 ORDER BY id LIMIT 1", [orgId]);
      if (storeRes.rowCount > 0) {
        pgStoreId = Number(storeRes.rows[0].id);
      }
    }

    if (!pgStoreId) {
      console.warn(`Item ${it[5]} (SKU ${it[4]}) skipped: no store for org ${orgId}.`);
      continue;
    }

    const sku = it[4] || `SKU-${it[0]}`;
    const name = it[5] || "Product";
    let productSlug = cleanSlug(it[6] || name);
    const image = it[7];
    const cost = Number(it[9]) || 0;
    const price = Number(it[10]) || 0;
    const brand = it[12];
    const size = it[13];
    const colour = it[14];
    const quantity = Number(it[16]) || 0;
    const createdAt = it[19] || new Date().toISOString();
    const updatedAt = it[20] || new Date().toISOString();
    const description = it[23];
    const metaTitle = it[24];
    const metaDescription = it[25];
    const isPublic = it[27] === "1" || it[27] === 1;
    const categoryName = categoryMap.get(String(it[28])) || "General";

    // Currency for store
    const storeInfo = await pool.query("SELECT default_currency FROM stores WHERE id = $1", [pgStoreId]);
    const currency = storeInfo.rows[0]?.default_currency || "PKR";

    // Check if product with same sku in store exists
    const existingProd = await pool.query("SELECT id FROM products WHERE organization_id = $1 AND store_id = $2 AND sku = $3", [orgId, pgStoreId, sku]);
    if (existingProd.rowCount > 0) {
      continue;
    }

    // Insert product
    const prodRes = await pool.query(
      `INSERT INTO products (
         organization_id, store_id, name, description, sku, brand, status, attributes,
         category_name, public_published, public_slug, public_description,
         seo_title, seo_description, featured_image_url, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'active', '{}'::jsonb, $7, $8, $9, $10, $11, $12, $13, COALESCE($14::timestamptz, now()), COALESCE($15::timestamptz, now()))
       RETURNING id`,
      [
        orgId, pgStoreId, name, description, sku, brand,
        categoryName, isPublic, productSlug, description,
        metaTitle, metaDescription, image, createdAt, updatedAt
      ]
    );

    const productId = Number(prodRes.rows[0].id);

    // Options for variant
    const options = {};
    if (size) options["Size"] = size;
    if (colour) options["Color"] = colour;

    // Insert variant
    const varRes = await pool.query(
      `INSERT INTO product_variants (
         organization_id, store_id, product_id, sku, cost, price, currency, active, options, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8::jsonb, COALESCE($9::timestamptz, now()), COALESCE($10::timestamptz, now()))
       RETURNING id`,
      [orgId, pgStoreId, productId, sku, cost, price, currency, JSON.stringify(options), createdAt, updatedAt]
    );

    const variantId = Number(varRes.rows[0].id);

    // Inventory balance at store default location
    let locationId = storeLocationMap.get(pgStoreId);
    if (!locationId) {
      const locRes = await pool.query("SELECT id FROM store_locations WHERE store_id = $1 LIMIT 1", [pgStoreId]);
      if (locRes.rowCount > 0) locationId = Number(locRes.rows[0].id);
    }

    if (locationId) {
      await pool.query(
        `INSERT INTO inventory_balances (organization_id, store_id, location_id, variant_id, quantity, updated_at)
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (organization_id, store_id, location_id, variant_id)
         DO UPDATE SET quantity = EXCLUDED.quantity`,
        [orgId, pgStoreId, locationId, variantId, quantity]
      );
    }

    migratedItems++;
  }

  // 5. Update Sequences
  console.log("\n--- Syncing PostgreSQL sequences ---");
  const tables = [
    ["users", "id"],
    ["organizations", "id"],
    ["stores", "id"],
    ["store_locations", "id"],
    ["storefronts", "id"],
    ["products", "id"],
    ["product_variants", "id"]
  ];

  for (const [table, col] of tables) {
    try {
      await pool.query(
        `SELECT setval(pg_get_serial_sequence($1, $2), COALESCE((SELECT MAX(${col}) FROM ${table}), 1))`,
        [table, col]
      );
    } catch (seqErr) {
      console.warn(`Could not sync sequence for ${table}:`, seqErr.message);
    }
  }

  console.log(`\nMigration completed successfully! Migrated ${migratedItems} items across all stores.`);
  await pool.end();
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
