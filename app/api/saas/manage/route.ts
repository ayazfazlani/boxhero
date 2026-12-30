import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";
import { saasQuery, saasTransaction, withSaasTenant } from "@/lib/saas-db";
import { isSaasDatabaseConnectionError } from "@/lib/saas-errors";
import { sanitizeRichTextHtml } from "@/lib/rich-text";
import { normalizeOptionalWhatsAppPhone } from "@/lib/whatsapp-phone";
import {
  sendSaasTeamAccessEmail,
  sendSaasTeamInvitationEmail,
  sendSaasTeamPasswordResetEmail,
} from "@/lib/saas-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isMissingBrandingMigration(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error && error.code === "42703" &&
    "message" in error && typeof error.message === "string" &&
    error.message.includes("brand_logo_url")
  );
}

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function slugify(value: string) {
  return value.toLocaleLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

const categoryLabels: Record<string, string> = {
  general_retail: "General retail",
  clothing: "Clothing & fashion",
  electronics: "Electronics",
  mobile: "Mobile shop & services",
  pharmacy: "Pharmacy",
  hotel: "Hotel & hospitality",
  other: "Other",
};

function validateLocation(value: JsonRecord) {
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const countryCode = typeof value.countryCode === "string" ? value.countryCode.trim().toUpperCase() : "";
  const timezone = typeof value.timezone === "string" ? value.timezone.trim() : "UTC";
  if (!name || name.length > 120 || !/^[A-Z]{2}$/.test(countryCode) || !validTimezone(timezone)) {
    return null;
  }
  const text = (field: string) => {
    const raw = value[field];
    return typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 160) : null;
  };
  return {
    name,
    countryCode,
    timezone,
    province: text("province"),
    city: text("city"),
    area: text("area"),
    addressLine: text("addressLine"),
    postalCode: text("postalCode"),
  };
}

async function writeAudit(action: string, userId: number, organizationId: number, resourceType: string, resourceId: string | null, metadata: JsonRecord = {}) {
  await saasQuery(
    `INSERT INTO audit_events(organization_id, actor_user_id, action, resource_type, resource_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [organizationId, userId, action, resourceType, resourceId, JSON.stringify(metadata)]
  );
}

export async function GET() {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    const canManageTeam = user.organizationPermissions.includes("team.manage");
    const canManageStores = user.permissions.includes("stores.manage");
    if (!canManageTeam && !canManageStores) {
      return fail(403, "You do not have permission to manage stores or team members.");
    }

    const result = await withSaasTenant(user.organization.id, user.id, async () => {
      const [organization, stores, members, roles, permissions, limits, categoryChoices] = await Promise.all([
        saasQuery(
          `SELECT o.name, o.business_category, o.brand_logo_url, o.owner_user_id,
                  CASE WHEN o.owner_user_id = $2 OR $3::boolean THEN u.email END AS owner_email,
                  CASE WHEN o.owner_user_id = $2 OR $3::boolean
                    THEN (u.email_verified_at IS NOT NULL) ELSE false
                  END AS owner_email_verified
           FROM organizations o
           JOIN users u ON u.id = o.owner_user_id
           WHERE o.id = $1`,
          [user.organization.id, user.id, canManageTeam]
        ),
        saasQuery(
          `SELECT st.id, st.name, st.slug, st.business_category,
                  COALESCE(st.category_name, 'Other') AS category_name,
                  st.default_currency, NULLIF(st.settings->>'whatsapp', '') AS whatsapp_phone,
                  st.status,
                  (SELECT jsonb_build_object(
                    'id', fs.id, 'slug', fs.slug, 'published', fs.published,
                    'publicEnabled', fs.public_enabled,
                    'name', fs.name, 'description', fs.description,
                    'seoTitle', fs.seo_title, 'seoDescription', fs.seo_description,
                    'logoUrl', fs.logo_url, 'bannerUrl', fs.banner_url,
                    'settings', fs.settings
                  ) FROM storefronts fs WHERE fs.organization_id = st.organization_id
                    AND fs.store_id = st.id) AS storefront,
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                      'id', l.id, 'name', l.name, 'countryCode', l.country_code,
                      'province', l.province, 'city', l.city, 'area', l.area,
                      'addressLine', l.address_line, 'postalCode', l.postal_code,
                      'timezone', l.timezone, 'isDefault', l.is_default
                    ) ORDER BY l.is_default DESC, l.name)
                    FROM store_locations l
                    WHERE l.organization_id = st.organization_id AND l.store_id = st.id
                  ), '[]'::jsonb) AS locations
           FROM stores st
           WHERE st.organization_id = $1
             AND ($2::boolean OR EXISTS (
               SELECT 1 FROM store_memberships sm
               WHERE sm.organization_id = st.organization_id AND sm.store_id = st.id
                 AND sm.user_id = $3
             ))
           ORDER BY st.id`,
          [user.organization.id, user.organizationPermissions.includes("stores.manage"), user.id]
        ),
        canManageTeam ? saasQuery(
          `SELECT om.user_id AS id, u.name, u.email, om.status,
                  COALESCE(jsonb_agg(jsonb_build_object(
                    'storeId', sm.store_id, 'storeName', st.name,
                    'roleId', sm.role_id, 'roleName', r.name
                  ) ORDER BY st.name) FILTER (WHERE sm.store_id IS NOT NULL), '[]'::jsonb) AS stores
           FROM organization_memberships om
           JOIN users u ON u.id = om.user_id
           LEFT JOIN store_memberships sm
             ON sm.organization_id = om.organization_id AND sm.user_id = om.user_id
           LEFT JOIN stores st ON st.organization_id = sm.organization_id AND st.id = sm.store_id
           LEFT JOIN roles r ON r.organization_id = sm.organization_id AND r.id = sm.role_id
           WHERE om.organization_id = $1
           GROUP BY om.user_id, u.name, u.email, om.status
           ORDER BY u.name`,
          [user.organization.id]
        ) : Promise.resolve({ rows: [] }),
        canManageTeam ? saasQuery(
          `SELECT r.id, r.name, r.description,
                  COALESCE(array_agg(DISTINCT p.key ORDER BY p.key)
                    FILTER (WHERE p.key IS NOT NULL), ARRAY[]::text[]) AS permissions
           FROM roles r
           LEFT JOIN role_permissions rp
             ON rp.organization_id = r.organization_id AND rp.role_id = r.id
           LEFT JOIN permissions p ON p.id = rp.permission_id
           WHERE r.organization_id = $1
           GROUP BY r.id ORDER BY r.name`,
          [user.organization.id]
        ) : Promise.resolve({ rows: [] }),
        canManageTeam ? saasQuery("SELECT key, description FROM permissions ORDER BY key") : Promise.resolve({ rows: [] }),
        saasQuery(
          `SELECT pf.feature_key, pf.limit_value, pf.enabled
           FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
           WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active')`,
          [user.organization.id]
        ),
        saasQuery(
          `SELECT DISTINCT COALESCE(category_name, 'Other') AS name,
                  business_category
           FROM stores
           WHERE organization_id = $1 AND category_name IS NOT NULL
           ORDER BY name`,
          [user.organization.id]
        ),
      ]);
      return {
        organization: organization.rows[0],
        stores: stores.rows,
        members: members.rows,
        roles: roles.rows,
        permissions: permissions.rows,
        limits: Object.fromEntries(limits.rows.map((row) => [
          row.feature_key,
          !row.enabled ? 0 : row.limit_value === null ? null : Number(row.limit_value),
        ])),
        features: Object.fromEntries(limits.rows.map((row) => [row.feature_key, row.enabled])),
        ownerUserId: organization.rows[0]?.owner_user_id ? Number(organization.rows[0].owner_user_id) : null,
        categoryChoices: categoryChoices.rows,
      };
    });

    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (isSaasDatabaseConnectionError(error)) {
      return fail(503, "The database is temporarily unreachable. Refresh and try again.");
    }
    if (isMissingBrandingMigration(error)) {
      return fail(503, "The organization branding migration is pending. Run npm run db:migrate and try again.");
    }
    console.error("[saas manage GET] request failed:", error);
    return fail(500, "We could not load store and team settings.");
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
      return fail(400, "Enter valid management details.");
    }
    if (!isRecord(value) || typeof value.action !== "string") {
      return fail(400, "Choose a valid management action.");
    }

    const action = value.action;
    const organizationId = user.organization.id;
    const userId = user.id;
    const orgPermission = (permission: string) => user.organizationPermissions.includes(permission);
    const activeStore = (storeId: number) => user.stores.some((store) => store.id === storeId);
    const roleCanBeAssigned = async (roleId: number, storeIds: number[] = []) => {
      const permissions = await saasQuery<{ key: string }>(
        `SELECT p.key FROM role_permissions rp
         JOIN permissions p ON p.id = rp.permission_id
         WHERE rp.organization_id = $1 AND rp.role_id = $2`,
        [organizationId, roleId]
      );
      return permissions.rows.every((permission) =>
        user.organizationPermissions.includes(permission.key) ||
        (storeIds.length > 0 && storeIds.every((storeId) =>
          user.stores.some((store) => store.id === storeId && store.permissions.includes(permission.key))
        ))
      );
    };
    const lockActiveSubscription = async () => {
      await saasQuery(
        "SELECT id FROM subscriptions WHERE organization_id = $1 AND status IN ('trialing', 'active') FOR UPDATE",
        [organizationId]
      );
    };

    const result = await withSaasTenant(organizationId, userId, () =>
      saasTransaction(async () => {
        if (action === "store.create") {
          if (!orgPermission("stores.manage")) throw new ManagementError(403, "Only an organization store manager can create stores.");
          const name = typeof value.name === "string" ? value.name.trim() : "";
          const category = typeof value.category === "string" ? value.category : user.organization.business_category;
          const categoryName = typeof value.categoryName === "string" && value.categoryName.trim()
            ? value.categoryName.trim().slice(0, 120)
            : categoryLabels[category] ?? "Other";
          const currency = typeof value.currency === "string" ? value.currency.trim().toUpperCase() : user.organization.default_currency;
          const location = isRecord(value.location) ? validateLocation(value.location) : null;
          if (!name || name.length > 120 || !/^[A-Z]{3}$/.test(currency) || !location ||
              !["general_retail", "clothing", "electronics", "mobile", "pharmacy", "hotel", "other"].includes(category)) {
            throw new ManagementError(400, "Enter a valid store name, category, currency, and first location.");
          }
          await lockActiveSubscription();
          const limit = await saasQuery<{ limit_value: string | null; enabled: boolean }>(
            `SELECT pf.limit_value, pf.enabled FROM subscriptions s
             JOIN plan_features pf ON pf.plan_id = s.plan_id
             WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active')
               AND pf.feature_key = 'stores'`,
            [organizationId]
          );
          const count = await saasQuery<{ count: string }>(
            "SELECT count(*) AS count FROM stores WHERE organization_id = $1",
            [organizationId]
          );
          if (!limit.rowCount || !limit.rows[0].enabled ||
              (limit.rows[0].limit_value !== null && Number(count.rows[0].count) >= Number(limit.rows[0].limit_value))) {
            throw new ManagementError(409, "Your current plan does not allow additional stores.");
          }
          const baseSlug = slugify(name);
          if (!baseSlug) throw new ManagementError(400, "Enter a store name with letters or numbers.");
          const existingSlugs = await saasQuery<{ slug: string }>(
            "SELECT slug FROM stores WHERE organization_id = $1 AND slug LIKE $2",
            [organizationId, `${baseSlug}%`]
          );
          const used = new Set(existingSlugs.rows.map((row) => row.slug));
          let slug = baseSlug;
          let suffix = 2;
          while (used.has(slug)) slug = `${baseSlug}-${suffix++}`;

          const created = await saasQuery<{ id: string }>(
            `INSERT INTO stores(organization_id, name, slug, business_category, category_name, default_currency)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [organizationId, name, slug, category, categoryName, currency]
          );
          const storeId = Number(created.rows[0].id);
          const locationsCount = await saasQuery<{ count: string }>(
            "SELECT count(*) AS count FROM store_locations WHERE organization_id = $1",
            [organizationId]
          );
          const locationLimit = await saasQuery<{ limit_value: string | null; enabled: boolean }>(
            `SELECT pf.limit_value, pf.enabled FROM subscriptions s
             JOIN plan_features pf ON pf.plan_id = s.plan_id
             WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active')
               AND pf.feature_key = 'locations'`,
            [organizationId]
          );
          if (!locationLimit.rowCount || !locationLimit.rows[0].enabled ||
              (locationLimit.rows[0].limit_value !== null &&
              Number(locationsCount.rows[0].count) >= Number(locationLimit.rows[0].limit_value))) {
            throw new ManagementError(409, "Your current plan does not have room for the first location in another store.");
          }
          await saasQuery(
            `INSERT INTO store_locations(
               organization_id, store_id, name, country_code, province, city, area,
               address_line, postal_code, timezone, is_default
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)`,
            [organizationId, storeId, location.name, location.countryCode, location.province, location.city,
              location.area, location.addressLine, location.postalCode, location.timezone]
          );
          const creatorRole = await saasQuery<{ role_id: string | null }>(
            `SELECT sm.role_id FROM store_memberships sm
             LEFT JOIN role_permissions rp ON rp.organization_id = sm.organization_id AND rp.role_id = sm.role_id
             LEFT JOIN permissions p ON p.id = rp.permission_id AND p.key = 'stores.manage'
             WHERE sm.organization_id = $1 AND sm.user_id = $2 AND (p.key IS NOT NULL OR $3::boolean)
             ORDER BY (p.key IS NOT NULL) DESC, sm.store_id LIMIT 1`,
            [organizationId, userId, orgPermission("stores.manage")]
          );
          const creatorRoleId = creatorRole.rows[0]?.role_id;
          await saasQuery(
            `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
             VALUES ($1, $2, $3, $4)`,
            [organizationId, storeId, userId, creatorRoleId ? Number(creatorRoleId) : null]
          );
          await writeAudit("store.created", userId, organizationId, "store", String(storeId), { name, slug });
          return { message: "Store created.", storeId };
        }

        if (action === "storefront.save") {
          if (!orgPermission("stores.manage")) {
            throw new ManagementError(403, "Only an organization store manager can manage public storefronts.");
          }
          const storeId = positiveId(value.storeId);
          const slug = typeof value.slug === "string" ? slugify(value.slug) : "";
          const published = value.published === true;
          const publicName = typeof value.name === "string" ? value.name.trim().slice(0, 120) : "";
          const publicDescription = typeof value.description === "string"
            ? sanitizeRichTextHtml(value.description.trim().slice(0, 100000)) : null;
          const seoTitle = typeof value.seoTitle === "string" ? value.seoTitle.trim().slice(0, 70) : null;
          const seoDescription = typeof value.seoDescription === "string" ? value.seoDescription.trim().slice(0, 160) : null;
          const logoUrl = typeof value.logoUrl === "string" ? value.logoUrl.trim().slice(0, 1000) : null;
          const bannerUrl = typeof value.bannerUrl === "string" ? value.bannerUrl.trim().slice(0, 1000) : null;
          const socialLinksRaw = isRecord(value.socialLinks) ? value.socialLinks : {};
          const socialLinks: Record<string, string> = {};
          for (const key of ["website", "instagram", "facebook", "tiktok", "youtube", "x", "linkedin", "pinterest", "snapchat"]) {
            const rawUrl = socialLinksRaw[key];
            if (typeof rawUrl !== "string" || !rawUrl.trim()) continue;
            if (rawUrl.length > 1000) {
              throw new ManagementError(400, `The ${key} link must be 1000 characters or fewer.`);
            }
            try {
              const parsedUrl = new URL(rawUrl.trim());
              if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("invalid protocol");
              socialLinks[key] = parsedUrl.toString();
            } catch {
              throw new ManagementError(400, `Enter a valid HTTP or HTTPS ${key} link.`);
            }
          }
          const locationIds = Array.isArray(value.locationIds)
            ? [...new Set(value.locationIds.map(positiveId).filter((id): id is number => id !== null))]
            : [];
          if (!storeId || !slug || slug.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
              !publicName ||
              !Array.isArray(value.locationIds) || value.locationIds.length > 100 ||
              locationIds.length !== value.locationIds.length) {
            throw new ManagementError(400, "Enter a valid storefront name and choose valid store locations.");
          }
          const [store, entitlement, locations] = await Promise.all([
            saasQuery<{ slug: string }>(
              "SELECT slug FROM stores WHERE organization_id = $1 AND id = $2 AND status = 'active' FOR UPDATE",
              [organizationId, storeId]
            ),
            saasQuery<{ status: string; enabled: boolean }>(
              `SELECT s.status, pf.enabled FROM subscriptions s
               JOIN plan_features pf ON pf.plan_id = s.plan_id
               WHERE s.organization_id = $1 AND pf.feature_key = 'public_store' FOR UPDATE OF s`,
              [organizationId]
            ),
            saasQuery(
              "SELECT id FROM store_locations WHERE organization_id = $1 AND store_id = $2 AND id = ANY($3::bigint[])",
              [organizationId, storeId, locationIds]
            ),
          ]);
          if (!store.rowCount) throw new ManagementError(404, "Active store not found.");
          if (!entitlement.rowCount || !entitlement.rows[0].enabled ||
              !["trialing", "active"].includes(entitlement.rows[0].status)) {
            throw new ManagementError(403, "Public storefront creation is not included in your active plan.");
          }
          if (locations.rowCount !== locationIds.length) {
            throw new ManagementError(400, "Choose only locations that belong to this store.");
          }
          await saasQuery(
            `INSERT INTO storefronts(
               organization_id, store_id, slug, published, name, description,
               seo_title, seo_description, logo_url, banner_url, settings
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
             ON CONFLICT (store_id) DO UPDATE
             SET slug = EXCLUDED.slug, published = EXCLUDED.published,
                 name = EXCLUDED.name, description = EXCLUDED.description,
                 seo_title = EXCLUDED.seo_title, seo_description = EXCLUDED.seo_description,
                 logo_url = EXCLUDED.logo_url, banner_url = EXCLUDED.banner_url,
                 settings = EXCLUDED.settings, updated_at = now()`,
            [
              organizationId, storeId, slug, published, publicName,
              publicDescription, seoTitle, seoDescription, logoUrl, bannerUrl,
              JSON.stringify({ locationIds, socialLinks }),
            ]
          );
          await writeAudit("storefront.saved", userId, organizationId, "storefront", String(storeId), {
            slug, published, locationIds,
          });
          return { message: "Public storefront settings saved." };
        }

        if (action === "store.update") {
          const storeId = positiveId(value.storeId);
          const name = typeof value.name === "string" ? value.name.trim() : "";
          const category = typeof value.category === "string" ? value.category : "";
          const categoryName = typeof value.categoryName === "string" && value.categoryName.trim()
            ? value.categoryName.trim().slice(0, 120)
            : categoryLabels[category] ?? "Other";
          const currency = typeof value.currency === "string" ? value.currency.trim().toUpperCase() : "";
          const status = typeof value.status === "string" ? value.status : "";
          const hasWhatsappFields =
            value.whatsappCountryCode !== undefined || value.whatsappNumber !== undefined;
          let whatsappPhone: string | null = null;
          if (hasWhatsappFields) {
            const whatsappCountryCode = typeof value.whatsappCountryCode === "string"
              ? value.whatsappCountryCode.trim()
              : "";
            const whatsappNumber = typeof value.whatsappNumber === "string"
              ? value.whatsappNumber.trim()
              : "";
            const parsedPhone = normalizeOptionalWhatsAppPhone(whatsappCountryCode, whatsappNumber);
            if (!parsedPhone.ok) throw new ManagementError(400, parsedPhone.error);
            whatsappPhone = parsedPhone.phone;
          }
          if (!storeId || !name || name.length > 120 ||
              !["general_retail", "clothing", "electronics", "mobile", "pharmacy", "hotel", "other"].includes(category) ||
              !/^[A-Z]{3}$/.test(currency) || !["active", "suspended", "closed"].includes(status)) {
            throw new ManagementError(400, "Enter valid store details.");
          }
          if (!orgPermission("stores.manage") && !activeStore(storeId)) throw new ManagementError(403, "You cannot manage this store.");
          if (!orgPermission("stores.manage") && !user.stores.find((store) => store.id === storeId)?.permissions.includes("stores.manage")) {
            throw new ManagementError(403, "You do not have permission to manage this store.");
          }
          const currentStore = await saasQuery<{ status: string }>(
            "SELECT status FROM stores WHERE organization_id = $1 AND id = $2",
            [organizationId, storeId]
          );
          if (!currentStore.rowCount) throw new ManagementError(404, "Store not found.");
          if (!orgPermission("stores.manage") && currentStore.rows[0].status !== status) {
            throw new ManagementError(403, "Only an organization-wide store manager can change store status.");
          }
          const updated = await saasQuery(
            `UPDATE stores SET name = $3, business_category = $4, category_name = $5,
                    default_currency = $6, status = $7,
                    settings = CASE WHEN $8::boolean THEN
                      CASE WHEN $9::text IS NULL
                        THEN COALESCE(settings, '{}'::jsonb) - 'whatsapp'
                        ELSE jsonb_set(COALESCE(settings, '{}'::jsonb), '{whatsapp}', to_jsonb($9::text), true)
                      END
                    ELSE settings END,
                    updated_at = now()
             WHERE organization_id = $1 AND id = $2`,
            [
              organizationId, storeId, name, category, categoryName, currency, status,
              hasWhatsappFields, whatsappPhone,
            ]
          );
          if (!updated.rowCount) throw new ManagementError(404, "Store not found.");
          await writeAudit("store.updated", userId, organizationId, "store", String(storeId), {
            name, category, currency, status,
            ...(hasWhatsappFields ? { whatsappConfigured: Boolean(whatsappPhone) } : {}),
          });
          return { message: "Store settings saved." };
        }

        if (action === "location.create" || action === "location.update") {
          const storeId = positiveId(value.storeId);
          const location = isRecord(value.location) ? validateLocation(value.location) : null;
          if (!storeId || !location) throw new ManagementError(400, "Enter valid location details.");
          if (!orgPermission("stores.manage") && (
            !activeStore(storeId) ||
            !user.stores.find((store) => store.id === storeId)?.permissions.includes("stores.manage")
          )) throw new ManagementError(403, "You do not have permission to manage this store’s locations.");

          if (action === "location.create") {
            await lockActiveSubscription();
            const [limit, count] = await Promise.all([
              saasQuery<{ limit_value: string | null; enabled: boolean }>(
                `SELECT pf.limit_value, pf.enabled FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
                 WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active') AND pf.feature_key = 'locations'`,
                [organizationId]
              ),
              saasQuery<{ count: string }>(
                "SELECT count(*) AS count FROM store_locations WHERE organization_id = $1",
                [organizationId]
              ),
            ]);
            if (!limit.rowCount || !limit.rows[0].enabled ||
                (limit.rows[0].limit_value !== null &&
                Number(count.rows[0].count) >= Number(limit.rows[0].limit_value))) {
              throw new ManagementError(409, "Your current plan has reached its location limit.");
            }
            const created = await saasQuery<{ id: string }>(
              `INSERT INTO store_locations(
                 organization_id, store_id, name, country_code, province, city, area,
                 address_line, postal_code, timezone
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
              [organizationId, storeId, location.name, location.countryCode, location.province, location.city,
                location.area, location.addressLine, location.postalCode, location.timezone]
            );
            await writeAudit("store.location.created", userId, organizationId, "store_location", created.rows[0].id, { storeId, name: location.name });
            return { message: "Location added." };
          }

          const locationId = positiveId(value.locationId);
          if (!locationId) throw new ManagementError(400, "Choose a valid location.");
          const updated = await saasQuery(
            `UPDATE store_locations SET name = $4, country_code = $5, province = $6, city = $7,
                    area = $8, address_line = $9, postal_code = $10, timezone = $11, updated_at = now()
             WHERE organization_id = $1 AND store_id = $2 AND id = $3`,
            [organizationId, storeId, locationId, location.name, location.countryCode, location.province,
              location.city, location.area, location.addressLine, location.postalCode, location.timezone]
          );
          if (!updated.rowCount) throw new ManagementError(404, "Location not found.");
          await writeAudit("store.location.updated", userId, organizationId, "store_location", String(locationId), { storeId, name: location.name });
          return { message: "Location settings saved." };
        }

        if (action === "team.add") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
          const roleId = positiveId(value.roleId);
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !roleId) {
            throw new ManagementError(400, "Enter a valid account email and role.");
          }
          const requestedStoreIds = Array.isArray(value.storeIds)
            ? [...new Set(value.storeIds.map((candidate) => positiveId(candidate)).filter((id): id is number => id !== null))]
            : [];
          if (requestedStoreIds.length > 50) throw new ManagementError(400, "Choose no more than 50 stores.");
          let storeIds = requestedStoreIds;
          if (!storeIds.length) {
            const fallbackStoreId = positiveId(value.storeId);
            const fallback = fallbackStoreId && user.stores.some((store) => store.id === fallbackStoreId)
              ? fallbackStoreId
              : user.stores[0]?.id;
            if (!fallback && orgPermission("stores.manage")) {
              const defaultStore = await saasQuery<{ id: string }>(
                `SELECT id FROM stores
                 WHERE organization_id = $1 AND status = 'active'
                 ORDER BY id LIMIT 1`,
                [organizationId]
              );
              if (defaultStore.rowCount) storeIds = [Number(defaultStore.rows[0].id)];
            } else if (fallback) {
              storeIds = [fallback];
            }
          }
          if (!storeIds.length) throw new ManagementError(400, "Choose a store or ensure this organization has a default store.");
          for (const storeId of storeIds) {
            if (!user.stores.some((store) => store.id === storeId) && !orgPermission("stores.manage")) {
              throw new ManagementError(403, "Choose only stores you can access.");
            }
          }
          const role = await saasQuery(
            "SELECT 1 FROM roles WHERE organization_id = $1 AND id = $2",
            [organizationId, roleId]
          );
          const store = await saasQuery(
            "SELECT id FROM stores WHERE organization_id = $1 AND id = ANY($2::bigint[]) AND status = 'active'",
            [organizationId, storeIds]
          );
          if (!role.rowCount || store.rowCount !== storeIds.length) throw new ManagementError(400, "Choose valid roles and active stores.");
          if (!await roleCanBeAssigned(roleId, storeIds)) {
            throw new ManagementError(403, "You cannot assign a role with permissions you do not have on every selected store.");
          }

          const target = await saasQuery<{ id: string; email_verified_at: Date | null }>(
            "SELECT id, email_verified_at FROM users WHERE lower(email) = $1",
            [email]
          );
          const isDevelopment = process.env.NODE_ENV === "development";
          const isNewUser = !target.rowCount;
          const targetId = isNewUser
            ? null
            : Number(target.rows[0].id);
          if (targetId === userId) throw new ManagementError(400, "You are already a member of this organization.");
          const existingMembership = targetId
            ? await saasQuery<{ status: string }>(
                "SELECT status FROM organization_memberships WHERE organization_id = $1 AND user_id = $2 FOR UPDATE",
                [organizationId, targetId]
              )
            : { rows: [], rowCount: 0 };
          if (!existingMembership.rowCount || existingMembership.rows[0].status === "suspended") {
            await lockActiveSubscription();
            const [memberLimit, memberCount] = await Promise.all([
              saasQuery<{ limit_value: string | null; enabled: boolean }>(
                `SELECT pf.limit_value, pf.enabled FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
                 WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active') AND pf.feature_key = 'members'`,
                [organizationId]
              ),
              saasQuery<{ count: string }>(
                "SELECT count(*) AS count FROM organization_memberships WHERE organization_id = $1 AND status IN ('active', 'invited')",
                [organizationId]
              ),
            ]);
            if (!memberLimit.rowCount || !memberLimit.rows[0].enabled ||
                (memberLimit.rows[0].limit_value !== null &&
                Number(memberCount.rows[0].count) >= Number(memberLimit.rows[0].limit_value))) {
              throw new ManagementError(409, "Your current plan has reached its team member limit.");
            }
          }

          let oneTimePassword: string | null = null;
          let finalTargetId = targetId;
          if (isNewUser) {
            const randomPassword = randomBytes(32).toString("base64url");
            const passwordHash = await bcrypt.hash(randomPassword, 12);
            const createdUser = await saasQuery<{ id: string }>(
              `INSERT INTO users(name, email, password, email_verified_at)
               VALUES ($1, $2, $3, $4) RETURNING id`,
              [
                email.slice(0, email.indexOf("@")).slice(0, 120) || "Team member",
                email,
                passwordHash,
                isDevelopment ? new Date() : null,
              ]
            );
            finalTargetId = Number(createdUser.rows[0].id);
            if (isDevelopment) oneTimePassword = randomPassword;
          }
          if (!finalTargetId) throw new Error("Could not create the invited account.");

          const needsInvitation = !isDevelopment &&
            (!target.rowCount || !target.rows[0].email_verified_at);
          if (isDevelopment && target.rowCount && !target.rows[0].email_verified_at) {
            await saasQuery(
              "UPDATE users SET email_verified_at = now() WHERE id = $1",
              [finalTargetId]
            );
          }
          const membershipStatus = needsInvitation ? "invited" : "active";
          if (existingMembership.rowCount) {
            await saasQuery(
              "UPDATE organization_memberships SET status = $3 WHERE organization_id = $1 AND user_id = $2",
              [organizationId, finalTargetId, membershipStatus]
            );
          } else {
            await saasQuery(
              "INSERT INTO organization_memberships(organization_id, user_id, status) VALUES ($1, $2, $3)",
              [organizationId, finalTargetId, membershipStatus]
            );
          }
          for (const storeId of storeIds) {
            await saasQuery(
              `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (organization_id, store_id, user_id)
               DO UPDATE SET role_id = EXCLUDED.role_id`,
              [organizationId, storeId, finalTargetId, roleId]
            );
          }
          let inviteToken: string | null = null;
          if (needsInvitation) {
            inviteToken = randomBytes(32).toString("base64url");
            await saasQuery(
              `INSERT INTO saas_team_invitations
                 (organization_id, user_id, invited_by, token_hash, expires_at, accepted_at)
               VALUES ($1, $2, $3, $4, now() + interval '7 days', NULL)
               ON CONFLICT (organization_id, user_id) DO UPDATE SET
                 invited_by = EXCLUDED.invited_by,
                 token_hash = EXCLUDED.token_hash,
                 expires_at = EXCLUDED.expires_at,
                 accepted_at = NULL,
                 created_at = now()`,
              [organizationId, finalTargetId, userId, createHash("sha256").update(inviteToken).digest("hex")]
            );
          }
          await writeAudit(
            needsInvitation ? "team.invitation.created" : "team.member.added",
            userId,
            organizationId,
            "user",
            String(finalTargetId),
            { storeIds, roleId, invited: needsInvitation }
          );
          const message = needsInvitation
            ? `Invitation prepared for ${email}.`
            : storeIds.length === 1
              ? "Team member added to the selected store."
              : `Team member added to ${storeIds.length} stores.`;
          return {
            message,
            ...(inviteToken ? { inviteToken } : {}),
            ...(oneTimePassword ? {
              developmentCredentials: { email, password: oneTimePassword },
              message: "Development-only team member created. Share the temporary password shown here.",
            } : {}),
          };
        }

        if (action === "team.assign-store" || action === "team.set-role") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          const storeId = positiveId(value.storeId);
          const roleId = positiveId(value.roleId);
          if (!targetId || !storeId || !roleId) throw new ManagementError(400, "Choose a member, store, and role.");
          const [role, owner, member, store] = await Promise.all([
            saasQuery("SELECT 1 FROM roles WHERE organization_id = $1 AND id = $2", [organizationId, roleId]),
            saasQuery<{ owner_user_id: string }>("SELECT owner_user_id FROM organizations WHERE id = $1", [organizationId]),
            saasQuery<{ status: string }>(
              "SELECT status FROM organization_memberships WHERE organization_id = $1 AND user_id = $2",
              [organizationId, targetId]
            ),
            saasQuery("SELECT 1 FROM stores WHERE organization_id = $1 AND id = $2 AND status = 'active'", [organizationId, storeId]),
          ]);
          if (!role.rowCount || !member.rowCount || !["active", "invited", "suspended"].includes(member.rows[0].status) || !store.rowCount) {
            throw new ManagementError(404, "Team member, role, or active store not found.");
          }
          if (Number(owner.rows[0]?.owner_user_id) === targetId) throw new ManagementError(403, "The organization owner’s access cannot be changed here.");
          if (!user.stores.some((accessibleStore) => accessibleStore.id === storeId) && !orgPermission("stores.manage")) {
            throw new ManagementError(403, "Choose a store you can access.");
          }
          if (!await roleCanBeAssigned(roleId, [storeId])) {
            throw new ManagementError(403, "You cannot assign a role with permissions you do not have on this store.");
          }
          await saasQuery(
            `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
             SELECT $1, $2, $3, $4
             WHERE EXISTS (SELECT 1 FROM stores WHERE organization_id = $1 AND id = $2)
             ON CONFLICT (organization_id, store_id, user_id)
             DO UPDATE SET role_id = EXCLUDED.role_id`,
            [organizationId, storeId, targetId, roleId]
          );
          await writeAudit(
            action === "team.assign-store" ? "team.member.store_assigned" : "team.member.role_changed",
            userId,
            organizationId,
            "user",
            String(targetId),
            { storeId, roleId }
          );
          return {
            message: action === "team.assign-store"
              ? "Store assigned to team member."
              : "Member role updated.",
          };
        }

        if (action === "team.remove-store") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          const storeId = positiveId(value.storeId);
          if (!targetId || !storeId || targetId === userId) {
            throw new ManagementError(400, "Choose another member and an assigned store.");
          }
          const owner = await saasQuery<{ owner_user_id: string }>(
            "SELECT owner_user_id FROM organizations WHERE id = $1",
            [organizationId]
          );
          if (Number(owner.rows[0].owner_user_id) === targetId) {
            throw new ManagementError(403, "The organization owner’s store access cannot be removed here.");
          }
          const membership = await saasQuery<{ status: string }>(
            "SELECT status FROM organization_memberships WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          if (!membership.rowCount || !["active", "invited", "suspended"].includes(membership.rows[0].status)) {
            throw new ManagementError(404, "Team member not found.");
          }
          if (!await saasQuery(
            "SELECT 1 FROM store_memberships WHERE organization_id = $1 AND store_id = $2 AND user_id = $3",
            [organizationId, storeId, targetId]
          ).then((result) => (result.rowCount ?? 0) > 0)) {
            throw new ManagementError(404, "Store access not found.");
          }
          await saasQuery(
            "DELETE FROM store_memberships WHERE organization_id = $1 AND store_id = $2 AND user_id = $3",
            [organizationId, storeId, targetId]
          );
          await writeAudit("team.member.store_removed", userId, organizationId, "user", String(targetId), { storeId });
          return { message: "Store access removed from team member." };
        }

        if (action === "team.remove" || action === "team.suspend") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          if (!targetId || targetId === userId) throw new ManagementError(400, "Choose another team member to remove.");
          const owner = await saasQuery<{ owner_user_id: string }>(
            "SELECT owner_user_id FROM organizations WHERE id = $1",
            [organizationId]
          );
          if (Number(owner.rows[0].owner_user_id) === targetId) throw new ManagementError(403, "The organization owner cannot be removed.");
          const removed = await saasQuery(
            "UPDATE organization_memberships SET status = 'suspended' WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          if (!removed.rowCount) throw new ManagementError(404, "Team member not found.");
          await writeAudit("team.member.suspended", userId, organizationId, "user", String(targetId));
          return { message: "Team member access suspended." };
        }

        if (action === "team.reactivate") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          if (!targetId || targetId === userId) throw new ManagementError(400, "Choose another team member to reactivate.");
          const owner = await saasQuery<{ owner_user_id: string }>(
            "SELECT owner_user_id FROM organizations WHERE id = $1",
            [organizationId]
          );
          if (Number(owner.rows[0]?.owner_user_id) === targetId) {
            throw new ManagementError(403, "The organization owner’s access cannot be changed here.");
          }
          const membership = await saasQuery<{ status: string }>(
            "SELECT status FROM organization_memberships WHERE organization_id = $1 AND user_id = $2 FOR UPDATE",
            [organizationId, targetId]
          );
          if (!membership.rowCount || membership.rows[0].status !== "suspended") {
            throw new ManagementError(404, "Suspended team member not found.");
          }
          await lockActiveSubscription();
          const [memberLimit, memberCount] = await Promise.all([
            saasQuery<{ limit_value: string | null; enabled: boolean }>(
              `SELECT pf.limit_value, pf.enabled FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id
               WHERE s.organization_id = $1 AND s.status IN ('trialing', 'active') AND pf.feature_key = 'members'`,
              [organizationId]
            ),
            saasQuery<{ count: string }>(
              "SELECT count(*) AS count FROM organization_memberships WHERE organization_id = $1 AND status IN ('active', 'invited')",
              [organizationId]
            ),
          ]);
          if (!memberLimit.rowCount || !memberLimit.rows[0].enabled ||
              (memberLimit.rows[0].limit_value !== null &&
              Number(memberCount.rows[0].count) >= Number(memberLimit.rows[0].limit_value))) {
            throw new ManagementError(409, "Your current plan has reached its team member limit.");
          }
          const currentAccess = await saasQuery<{ store_id: string }>(
            "SELECT store_id FROM store_memberships WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          if (!currentAccess.rowCount) {
            const storeId = positiveId(value.storeId) ?? user.stores[0]?.id;
            const roleId = positiveId(value.roleId);
            if (!storeId || !roleId) {
              throw new ManagementError(400, "Choose an active store and role to restore this member’s access.");
            }
            if (!user.stores.some((store) => store.id === storeId) && !orgPermission("stores.manage")) {
              throw new ManagementError(403, "Choose a store you can access.");
            }
            const [store, role] = await Promise.all([
              saasQuery("SELECT 1 FROM stores WHERE organization_id = $1 AND id = $2 AND status = 'active'", [organizationId, storeId]),
              saasQuery("SELECT 1 FROM roles WHERE organization_id = $1 AND id = $2", [organizationId, roleId]),
            ]);
            if (!store.rowCount || !role.rowCount || !await roleCanBeAssigned(roleId, [storeId])) {
              throw new ManagementError(400, "Choose a valid active store and assignable role.");
            }
            await saasQuery(
              `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (organization_id, store_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id`,
              [organizationId, storeId, targetId, roleId]
            );
          }
          await saasQuery(
            "UPDATE organization_memberships SET status = 'active' WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          await writeAudit("team.member.reactivated", userId, organizationId, "user", String(targetId));
          return { message: "Team member reactivated with their previous store access." };
        }

        if (action === "team.delete") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          if (!targetId || targetId === userId) throw new ManagementError(400, "Choose another team member to delete.");
          const owner = await saasQuery<{ owner_user_id: string }>(
            "SELECT owner_user_id FROM organizations WHERE id = $1",
            [organizationId]
          );
          if (Number(owner.rows[0]?.owner_user_id) === targetId) {
            throw new ManagementError(403, "The organization owner cannot be removed.");
          }
          const membership = await saasQuery(
            "SELECT 1 FROM organization_memberships WHERE organization_id = $1 AND user_id = $2 AND status = 'suspended' FOR UPDATE",
            [organizationId, targetId]
          );
          if (!membership.rowCount) throw new ManagementError(404, "Suspended team member not found.");
          await writeAudit("team.member.deleted", userId, organizationId, "user", String(targetId));
          await saasQuery(
            "DELETE FROM saas_team_invitations WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          await saasQuery(
            "DELETE FROM saas_team_password_resets WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          await saasQuery(
            "DELETE FROM store_memberships WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          await saasQuery(
            "DELETE FROM membership_roles WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          await saasQuery(
            "DELETE FROM organization_memberships WHERE organization_id = $1 AND user_id = $2",
            [organizationId, targetId]
          );
          return { message: "Member removed from this organization. Their account and access to other organizations are unchanged." };
        }

        if (action === "team.password-reset") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage team members.");
          const targetId = positiveId(value.userId);
          if (!targetId || targetId === userId) throw new ManagementError(400, "Choose another team member.");
          const [owner, member] = await Promise.all([
            saasQuery<{ owner_user_id: string }>("SELECT owner_user_id FROM organizations WHERE id = $1", [organizationId]),
            saasQuery<{ email: string }>(
              `SELECT u.email FROM users u
               JOIN organization_memberships om ON om.user_id = u.id
               WHERE om.organization_id = $1 AND om.user_id = $2`,
              [organizationId, targetId]
            ),
          ]);
          if (Number(owner.rows[0]?.owner_user_id) === targetId) {
            throw new ManagementError(403, "The organization owner’s password cannot be reset here.");
          }
          if (!member.rowCount) throw new ManagementError(404, "Team member not found.");
          const resetToken = randomBytes(32).toString("base64url");
          await saasQuery(
            `INSERT INTO saas_team_password_resets
               (organization_id, user_id, token_hash, expires_at, used_at)
             VALUES ($1, $2, $3, now() + interval '1 hour', NULL)
             ON CONFLICT (organization_id, user_id) DO UPDATE SET
               token_hash = EXCLUDED.token_hash,
               expires_at = EXCLUDED.expires_at,
               used_at = NULL,
               created_at = now()`,
            [organizationId, targetId, createHash("sha256").update(resetToken).digest("hex")]
          );
          await writeAudit("team.member.password_reset_requested", userId, organizationId, "user", String(targetId));
          return { message: "Password reset link prepared.", resetEmail: member.rows[0].email, passwordResetToken: resetToken };
        }

        if (action === "role.create" || action === "role.update-permissions") {
          if (!orgPermission("team.manage")) throw new ManagementError(403, "You do not have permission to manage roles.");
          const name = typeof value.name === "string" ? value.name.trim() : "";
          const description = typeof value.description === "string" ? value.description.trim().slice(0, 500) : "";
          const keys = Array.isArray(value.permissions)
            ? [...new Set(value.permissions.filter((permission): permission is string => typeof permission === "string"))]
            : [];
          if (keys.length > 30 || keys.some((key) => !orgPermission(key))) {
            throw new ManagementError(403, "A role can only grant permissions you have organization-wide.");
          }
          const validPermissions = await saasQuery<{ key: string }>(
            "SELECT key FROM permissions WHERE key = ANY($1::text[])",
            [keys]
          );
          if (validPermissions.rowCount !== keys.length) throw new ManagementError(400, "Choose valid permissions.");
          let roleId: number;
          if (action === "role.create") {
            if (!name || name.length > 80 || name.toLowerCase() === "owner") {
              throw new ManagementError(400, "Enter a valid custom role name.");
            }
            const created = await saasQuery<{ id: string }>(
              `INSERT INTO roles(organization_id, name, description)
               VALUES ($1, $2, $3) RETURNING id`,
              [organizationId, name, description || null]
            );
            roleId = Number(created.rows[0].id);
          } else {
            const existingId = positiveId(value.roleId);
            if (!existingId) throw new ManagementError(400, "Choose a valid custom role.");
            const role = await saasQuery<{ name: string }>(
              "SELECT name FROM roles WHERE organization_id = $1 AND id = $2 FOR UPDATE",
              [organizationId, existingId]
            );
            if (!role.rowCount || role.rows[0].name.toLowerCase() === "owner") {
              throw new ManagementError(403, "The built-in Owner role cannot be edited.");
            }
            roleId = existingId;
            if (name) {
              await saasQuery(
                "UPDATE roles SET name = $3, description = $4 WHERE organization_id = $1 AND id = $2",
                [organizationId, roleId, name, description || null]
              );
            }
            await saasQuery("DELETE FROM role_permissions WHERE organization_id = $1 AND role_id = $2", [organizationId, roleId]);
          }
          if (keys.length) {
            await saasQuery(
              `INSERT INTO role_permissions(organization_id, role_id, permission_id)
               SELECT $1, $2, p.id FROM permissions p WHERE p.key = ANY($3::text[])`,
              [organizationId, roleId, keys]
            );
          }
          await writeAudit(action === "role.create" ? "team.role.created" : "team.role.permissions_updated", userId, organizationId, "role", String(roleId), { permissions: keys });
          return { message: action === "role.create" ? "Role created." : "Role permissions saved." };
        }

        if (action === "settings.update") {
          if (!orgPermission("stores.manage")) throw new ManagementError(403, "You do not have permission to update organization settings.");
          const name = typeof value.name === "string" ? value.name.trim() : "";
          const category = typeof value.category === "string" ? value.category : "";
          const brandLogoUrl = typeof value.brandLogoUrl === "string" ? value.brandLogoUrl.trim() : "";
          let validBrandLogoUrl = "";
          if (brandLogoUrl) {
            try {
              const parsedUrl = new URL(brandLogoUrl);
              if (!["http:", "https:"].includes(parsedUrl.protocol) || brandLogoUrl.length > 1000) {
                throw new Error("invalid URL");
              }
              validBrandLogoUrl = parsedUrl.toString();
            } catch {
              throw new ManagementError(400, "Enter a valid HTTP or HTTPS logo URL.");
            }
          }
          if (!name || name.length > 120 ||
              !["general_retail", "clothing", "electronics", "mobile", "pharmacy", "hotel", "other"].includes(category)) {
            throw new ManagementError(400, "Enter a valid business name and default store category.");
          }
          await saasQuery(
            `UPDATE organizations SET name = $2, business_category = $3,
                    brand_logo_url = $4, updated_at = now()
             WHERE id = $1`,
            [organizationId, name, category, validBrandLogoUrl || null]
          );
          await writeAudit("organization.settings.updated", userId, organizationId, "organization", String(organizationId), { name, category, hasBrandLogo: Boolean(validBrandLogoUrl) });
          return { message: "Organization settings saved." };
        }

        throw new ManagementError(400, "That management action is not supported.");
      })
    );
    const responseResult: JsonRecord = { ...result };
    const inviteToken = "inviteToken" in responseResult && typeof responseResult.inviteToken === "string"
      ? responseResult.inviteToken
      : null;
    const resetToken = "passwordResetToken" in responseResult && typeof responseResult.passwordResetToken === "string"
      ? responseResult.passwordResetToken
      : null;
    const resetEmail = "resetEmail" in responseResult && typeof responseResult.resetEmail === "string"
      ? responseResult.resetEmail
      : null;
    delete responseResult.inviteToken;
    delete responseResult.passwordResetToken;
    delete responseResult.resetEmail;
    if (resetToken && resetEmail) {
      try {
        await sendSaasTeamPasswordResetEmail(
          resetEmail,
          user.organization.name,
          user.name,
          resetToken
        );
        responseResult.message = `Password reset email sent to ${resetEmail}.`;
      } catch (error) {
        console.error("[saas team password reset] email delivery failed", {
          name: error instanceof Error ? error.name : typeof error,
        });
        responseResult.message = `Could not send the password reset email to ${resetEmail}. Check SMTP settings and try again.`;
      }
    }
    if (inviteToken) {
      try {
        await sendSaasTeamInvitationEmail(
          typeof value.email === "string" ? value.email.trim().toLowerCase() : "",
          user.organization.name,
          user.name,
          inviteToken
        );
        responseResult.message = `${String(responseResult.message)} An invitation email was sent.`;
      } catch (error) {
        console.error("[saas team invitation] email delivery failed", {
          name: error instanceof Error ? error.name : typeof error,
        });
        responseResult.message = `${String(responseResult.message)} The invitation is saved, but email delivery failed. Check SMTP settings and add the same email again to resend.`;
      }
    } else if (action === "team.add" && process.env.NODE_ENV !== "development") {
      try {
        await sendSaasTeamAccessEmail(
          typeof value.email === "string" ? value.email.trim().toLowerCase() : "",
          user.organization.name,
          user.name
        );
        responseResult.message = `${String(responseResult.message)} An access email was sent.`;
      } catch (error) {
        console.error("[saas team access] email delivery failed", {
          name: error instanceof Error ? error.name : typeof error,
        });
        responseResult.message = `${String(responseResult.message)} The member was added, but the access email could not be sent. Check SMTP settings.`;
      }
    }
    return NextResponse.json(responseResult, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (isSaasDatabaseConnectionError(error)) {
      return fail(503, "The database connection failed. Check whether your changes were applied before retrying.");
    }
    if (error instanceof ManagementError) return fail(error.status, error.message);
    if (isMissingBrandingMigration(error)) {
      return fail(503, "The organization branding migration is pending. Run npm run db:migrate and try again.");
    }
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return fail(409, "A role, store, or storefront slug already exists.");
    }
    console.error("[saas manage POST] request failed:", error);
    return fail(500, "We could not save these management settings.");
  }
}

class ManagementError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}
