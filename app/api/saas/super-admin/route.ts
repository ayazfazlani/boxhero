import { NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";
import {
  isDevelopmentSaasSuperAdmin,
  withSaasPlatformAdmin,
} from "@/lib/saas-platform-admin";
import { saasQuery, saasTransaction } from "@/lib/saas-db";
import { assignTenantDefaultAccess } from "@/lib/saas-tenant-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;
const categories = ["general_retail", "clothing", "electronics", "mobile", "pharmacy", "hotel", "other"];
const subscriptionStatuses = [
  "trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused",
];
const featureKeys = ["stores", "members", "products", "locations", "barcode_scanning", "public_store"];

class AdminRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isPendingPlatformMigration(error: unknown) {
  return Boolean(
    error && typeof error === "object" && "code" in error &&
    (error.code === "42P01" || error.code === "42883" || error.code === "42703")
  );
}

function limitValue(value: unknown): number | null | undefined {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 1_000_000_000
    ? parsed
    : undefined;
}

function validCurrency(value: string): boolean {
  if (!/^[A-Z]{3}$/.test(value)) return false;
  try {
    new Intl.NumberFormat("en-US", { style: "currency", currency: value });
    return true;
  } catch {
    return false;
  }
}

function validPriceAmount(value: number): boolean {
  return Number.isFinite(value) &&
    value >= 0 &&
    value <= 99_999_999.99 &&
    Number(value.toFixed(2)) === value;
}

async function writePlatformAudit(
  userId: number,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: JsonRecord,
  organizationId?: number
) {
  await saasQuery(
    `INSERT INTO platform_admin_audit_events(actor_user_id, action, resource_type, resource_id, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, action, resourceType, resourceId, JSON.stringify(metadata)]
  );
  if (organizationId !== undefined) {
    await saasQuery(
      `INSERT INTO audit_events(organization_id, actor_user_id, action, resource_type, resource_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [organizationId, userId, action, resourceType, resourceId, JSON.stringify(metadata)]
    );
  }
}

export async function GET() {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your verified business account.");
    if (!user.isPlatformAdmin) return fail(403, "Super Admin access is not enabled for this account.");

    const result = await withSaasPlatformAdmin(user.id, async () => {
      const [metrics, tenants, plans, permissions, users, activity, webhookEvents, publicStores, billingRevenue] = await Promise.all([
        saasQuery(
          `SELECT
             (SELECT count(*) FROM organizations) AS organizations,
             (SELECT count(*) FROM organizations WHERE status = 'active') AS active_organizations,
             (SELECT count(*) FROM users) AS users,
             (SELECT count(*) FROM stores) AS stores,
             (SELECT count(*) FROM subscriptions
              WHERE status = 'active' AND stripe_subscription_id IS NOT NULL) AS active_stripe_subscriptions,
             (SELECT count(*) FROM subscriptions WHERE status = 'trialing') AS trialing_subscriptions,
             (SELECT count(DISTINCT organization_id) FROM platform_billing_invoices
              WHERE status = 'paid' AND amount_paid > 0) AS paid_invoice_tenants,
             (SELECT count(*) FROM platform_billing_invoices WHERE status = 'paid') AS paid_invoice_count,
             (SELECT count(*) FROM platform_billing_invoices
              WHERE status = 'open'
                AND (attempt_count > 0 OR last_payment_failed_at IS NOT NULL)) AS failed_invoice_count,
             (SELECT count(*) FROM platform_billing_invoices WHERE status = 'open') AS open_invoice_count,
             (SELECT count(*) FROM subscriptions WHERE status IN ('past_due', 'unpaid')) AS payment_attention,
             (SELECT count(*) FROM subscriptions WHERE status = 'canceled') AS canceled_subscriptions,
             (SELECT count(*) FROM stripe_webhook_events WHERE processed_at IS NULL) AS pending_webhooks`
        ),
        saasQuery(
          `SELECT o.id, o.name, o.slug, o.business_category, o.default_currency, o.timezone,
                  o.status AS organization_status, o.created_at, o.updated_at,
                  owner.id AS owner_user_id, owner.name AS owner_name, owner.email AS owner_email,
                  s.id AS subscription_id, s.status AS subscription_status, s.plan_id,
                  p.key AS plan_key, p.name AS plan_name,
                  s.current_period_start, s.current_period_end, s.cancel_at_period_end,
                  s.stripe_customer_id, s.stripe_subscription_id, s.updated_at AS subscription_updated_at,
                  (SELECT count(*) FROM organization_memberships m
                   WHERE m.organization_id = o.id AND m.status = 'active') AS member_count,
                  (SELECT count(*) FROM stores st
                   WHERE st.organization_id = o.id AND st.status = 'active') AS store_count,
                  (SELECT count(*) FROM products pr
                   WHERE pr.organization_id = o.id AND pr.status = 'active') AS product_count,
                  (SELECT count(*) FROM inventory_movements im
                   WHERE im.organization_id = o.id AND im.created_at >= now() - interval '30 days') AS movement_count,
                  (SELECT count(*) FROM roles r
                   WHERE r.organization_id = o.id) AS role_count,
                  COALESCE((
                    SELECT array_agg(DISTINCT p.key ORDER BY p.key)
                    FROM role_permissions rp
                    JOIN permissions p ON p.id = rp.permission_id
                    WHERE rp.organization_id = o.id
                      AND rp.role_id IN (
                        SELECT mr.role_id FROM membership_roles mr
                        WHERE mr.organization_id = o.id AND mr.user_id = o.owner_user_id
                        UNION
                        SELECT sm.role_id FROM store_memberships sm
                        WHERE sm.organization_id = o.id AND sm.user_id = o.owner_user_id AND sm.role_id IS NOT NULL
                      )
                  ), ARRAY[]::text[]) AS owner_permissions
           FROM organizations o
           JOIN users owner ON owner.id = o.owner_user_id
           LEFT JOIN subscriptions s ON s.organization_id = o.id
           LEFT JOIN plans p ON p.id = s.plan_id
           ORDER BY o.created_at DESC, o.id DESC
           LIMIT 1000`
        ),
        saasQuery(
          `SELECT p.id, p.key, p.name, p.active, p.sort_order, p.created_at,
                  p.description, p.monthly_price, p.yearly_price, p.currency, p.featured,
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                      'key', pf.feature_key, 'enabled', pf.enabled, 'limit', pf.limit_value
                    ) ORDER BY pf.feature_key)
                    FROM plan_features pf WHERE pf.plan_id = p.id
                  ), '[]'::jsonb) AS features,
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                      'id', bp.id, 'stripePriceId', bp.stripe_price_id,
                      'currency', bp.currency, 'interval', bp.interval, 'active', bp.active
                    ) ORDER BY bp.interval, bp.currency)
                    FROM billing_prices bp WHERE bp.plan_id = p.id
                  ), '[]'::jsonb) AS prices
           FROM plans p ORDER BY p.sort_order, p.id`
        ),
        saasQuery(
          `SELECT key, description FROM permissions ORDER BY key`
        ),
        saasQuery(
          `SELECT u.id, u.name, u.email, u.email_verified_at, u.created_at,
                  (SELECT count(*) FROM organization_memberships om
                   WHERE om.user_id = u.id AND om.status = 'active') AS active_membership_count,
                  EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = u.id) AS is_platform_admin,
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                      'organizationId', om.organization_id,
                      'organizationName', o.name,
                      'organizationSlug', o.slug,
                      'membershipStatus', om.status,
                      'isOwner', o.owner_user_id = u.id
                    ) ORDER BY o.name)
                    FROM organization_memberships om
                    JOIN organizations o ON o.id = om.organization_id
                    WHERE om.user_id = u.id
                  ), '[]'::jsonb) AS organizations
           FROM users u
           ORDER BY u.created_at DESC, u.id DESC
           LIMIT 2000`
        ),
        saasQuery(
          `SELECT ae.id, ae.actor_user_id, u.name AS actor_name, ae.action,
                  ae.resource_type, ae.resource_id, ae.metadata, ae.created_at
           FROM platform_admin_audit_events ae
           LEFT JOIN users u ON u.id = ae.actor_user_id
           ORDER BY ae.created_at DESC, ae.id DESC LIMIT 100`
        ),
        saasQuery(
          `SELECT id, event_type, received_at, processed_at
           FROM stripe_webhook_events ORDER BY received_at DESC LIMIT 50`
        ),
        saasQuery(
          `SELECT fs.id, fs.slug, fs.published, fs.public_enabled, fs.updated_at,
                  COALESCE(fs.name, st.name) AS name,
                  o.id AS organization_id, o.name AS organization_name,
                  o.status AS organization_status, owner.email AS owner_email,
                  (SELECT count(*) FROM products p
                   WHERE p.organization_id = fs.organization_id
                     AND p.store_id = fs.store_id
                     AND p.public_published = true
                     AND p.status = 'active') AS product_count
           FROM storefronts fs
           JOIN stores st ON st.organization_id = fs.organization_id AND st.id = fs.store_id
           JOIN organizations o ON o.id = fs.organization_id
           JOIN users owner ON owner.id = o.owner_user_id
           ORDER BY fs.published DESC, o.name, fs.name NULLS LAST, st.name`
        ),
        saasQuery(
          `SELECT currency, sum(amount_paid)::text AS amount_paid_minor,
                  count(*)::text AS paid_invoice_count
           FROM platform_billing_invoices
           WHERE status = 'paid'
           GROUP BY currency
           ORDER BY currency`
        ),
      ]);
      return {
        metrics: metrics.rows[0],
        tenants: tenants.rows,
        plans: plans.rows,
        permissions: permissions.rows,
        users: users.rows.map((platformUser) => ({
          ...platformUser,
          is_environment_admin: isDevelopmentSaasSuperAdmin(String(platformUser.email)),
        })),
        activity: activity.rows,
        webhookEvents: webhookEvents.rows,
        publicStores: publicStores.rows,
        billingRevenue: billingRevenue.rows,
      };
    });

    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas super-admin GET] request failed:", error);
    if (isPendingPlatformMigration(error)) {
      return fail(503, "Super Admin database migration is pending. Configure SAAS_MIGRATIONS_DATABASE_URL and run npm run db:migrate.");
    }
    return fail(500, "We could not load the platform dashboard.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your verified business account.");
    if (!user.isPlatformAdmin) return fail(403, "Super Admin access is not enabled for this account.");

    let value: unknown;
    try {
      value = await request.json();
    } catch {
      return fail(400, "Enter valid platform management details.");
    }
    if (!isRecord(value) || typeof value.action !== "string") {
      return fail(400, "Choose a valid platform management action.");
    }

    const result = await withSaasPlatformAdmin(user.id, () => saasTransaction(async () => {
      if (value.action === "storefront.publish.update") {
        const storefrontId = positiveId(value.storefrontId);
        const publicEnabled = value.publicEnabled;
        if (!storefrontId || typeof publicEnabled !== "boolean") {
          throw new AdminRequestError(400, "Choose a storefront and a valid public visibility setting.");
        }
        const updated = await saasQuery<{
          organization_id: string;
          slug: string;
          name: string | null;
          published: boolean;
        }>(
          `UPDATE storefronts
           SET public_enabled = $2,
               published = CASE WHEN $2 THEN true ELSE published END,
               updated_at = now()
           WHERE id = $1
           RETURNING organization_id, slug, name, published`,
          [storefrontId, publicEnabled]
        );
        if (!updated.rowCount) throw new AdminRequestError(404, "Public storefront not found.");
        const storefront = updated.rows[0];
        await writePlatformAudit(
          user.id,
          publicEnabled ? "platform.storefront.enabled" : "platform.storefront.disabled",
          "storefront",
          String(storefrontId),
          { publicEnabled, published: storefront.published, slug: storefront.slug, name: storefront.name }
        );
        return {
          message: publicEnabled
            ? "Public storefront is enabled and published."
            : "Public storefront is disabled and hidden.",
        };
      }

      if (value.action === "tenant.update") {
        const organizationId = positiveId(value.organizationId);
        const status = typeof value.status === "string" ? value.status : "";
        if (!organizationId || !["active", "suspended", "closed"].includes(status)) {
          throw new AdminRequestError(400, "Choose a tenant and valid status.");
        }
        const updated = await saasQuery(
          "UPDATE organizations SET status = $2, updated_at = now() WHERE id = $1",
          [organizationId, status]
        );
        if (!updated.rowCount) throw new AdminRequestError(404, "Tenant not found.");
        await writePlatformAudit(user.id, "platform.tenant.status_changed", "organization",
          String(organizationId), { status }, organizationId);
        return { message: "Tenant status updated." };
      }

      if (value.action === "tenant.assign-access") {
        if (value.bulkMissing === true) {
          const missing = await saasQuery<{ id: string }>(
            `SELECT o.id
             FROM organizations o
             WHERE NOT EXISTS (
               SELECT 1 FROM role_permissions rp
               JOIN membership_roles mr
                 ON mr.organization_id = rp.organization_id AND mr.role_id = rp.role_id
               WHERE rp.organization_id = o.id AND mr.user_id = o.owner_user_id
             )
             ORDER BY o.id`
          );
          let updatedCount = 0;
          for (const row of missing.rows) {
            const orgId = Number(row.id);
            const assigned = await assignTenantDefaultAccess(orgId);
            await writePlatformAudit(
              user.id,
              "platform.tenant.default_access_assigned",
              "organization",
              String(orgId),
              {
                role: assigned.roleName,
                permissionCount: assigned.permissionKeys.length,
                storesLinked: assigned.storesLinked,
                bulk: true,
              },
              orgId
            );
            updatedCount += 1;
          }
          return {
            message: updatedCount
              ? `Assigned default Owner role and permissions to ${updatedCount} tenant${updatedCount === 1 ? "" : "s"}.`
              : "All tenants already have default role permissions assigned.",
          };
        }

        const organizationId = positiveId(value.organizationId);
        if (!organizationId) {
          throw new AdminRequestError(400, "Choose a valid tenant.");
        }
        const permissionKeys = Array.isArray(value.permissions)
          ? [...new Set(value.permissions.filter((item): item is string => typeof item === "string"))]
          : undefined;
        try {
          const assigned = await assignTenantDefaultAccess(organizationId, permissionKeys);
          await writePlatformAudit(
            user.id,
            "platform.tenant.default_access_assigned",
            "organization",
            String(organizationId),
            {
              role: assigned.roleName,
              permissions: assigned.permissionKeys,
              storesLinked: assigned.storesLinked,
              subscriptionCreated: assigned.subscriptionCreated,
            },
            organizationId
          );
          return {
            message: `Assigned ${assigned.roleName} role with ${assigned.permissionKeys.length} permission${assigned.permissionKeys.length === 1 ? "" : "s"}.`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Could not assign tenant access.";
          throw new AdminRequestError(msg === "Tenant not found." ? 404 : 400, msg);
        }
      }

      if (value.action === "subscription.update") {
        const organizationId = positiveId(value.organizationId);
        const planId = positiveId(value.planId);
        const status = typeof value.status === "string" ? value.status : "";
        const periodEndInput = typeof value.currentPeriodEnd === "string" ? value.currentPeriodEnd.trim() : "";
        const cancelAtPeriodEnd = value.cancelAtPeriodEnd === true;
        if (!organizationId || !planId || !subscriptionStatuses.includes(status)) {
          throw new AdminRequestError(400, "Choose a tenant, plan, and valid subscription status.");
        }
        const [organization, plan] = await Promise.all([
          saasQuery<{ id: string }>("SELECT id FROM organizations WHERE id = $1 FOR UPDATE", [organizationId]),
          saasQuery<{ id: string; active: boolean }>("SELECT id, active FROM plans WHERE id = $1", [planId]),
        ]);
        if (!organization.rowCount || !plan.rowCount) throw new AdminRequestError(404, "Tenant or plan not found.");
        if (!plan.rows[0].active) throw new AdminRequestError(409, "Activate this plan before assigning it to a subscription.");
        const periodEnd = periodEndInput ? new Date(periodEndInput) : null;
        if (periodEndInput && Number.isNaN(periodEnd?.getTime())) {
          throw new AdminRequestError(400, "Enter a valid subscription period end date.");
        }
        const updated = await saasQuery<{ id: string }>(
          `INSERT INTO subscriptions(
             organization_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end
           )
           VALUES ($1, $2, $3, now(), $4, $5)
           ON CONFLICT (organization_id) DO UPDATE
             SET plan_id = EXCLUDED.plan_id,
                 status = EXCLUDED.status,
                 current_period_end = EXCLUDED.current_period_end,
                 cancel_at_period_end = EXCLUDED.cancel_at_period_end,
                 updated_at = now()
           RETURNING id`,
          [organizationId, planId, status, periodEnd, cancelAtPeriodEnd]
        );
        await writePlatformAudit(user.id, "platform.subscription.updated", "subscription",
          updated.rows[0].id, { planId, status, currentPeriodEnd: periodEnd?.toISOString() ?? null, cancelAtPeriodEnd }, organizationId);
        return { message: "Subscription record updated." };
      }

      if (value.action === "user.membership.update") {
        const organizationId = positiveId(value.organizationId);
        const targetUserId = positiveId(value.userId);
        const status = typeof value.status === "string" ? value.status : "";
        if (!organizationId || !targetUserId || !["active", "suspended"].includes(status)) {
          throw new AdminRequestError(400, "Choose an account, tenant, and valid membership status.");
        }
        const [tenant, target] = await Promise.all([
          saasQuery<{ owner_user_id: string }>(
            "SELECT owner_user_id FROM organizations WHERE id = $1 FOR UPDATE",
            [organizationId]
          ),
          saasQuery<{ id: string }>("SELECT id FROM users WHERE id = $1", [targetUserId]),
        ]);
        if (!tenant.rowCount || !target.rowCount) throw new AdminRequestError(404, "Account or tenant not found.");
        if (Number(tenant.rows[0].owner_user_id) === targetUserId) {
          throw new AdminRequestError(403, "The tenant owner’s access cannot be suspended from this control.");
        }
        const updated = await saasQuery(
          `UPDATE organization_memberships SET status = $3
           WHERE organization_id = $1 AND user_id = $2`,
          [organizationId, targetUserId, status]
        );
        if (!updated.rowCount) throw new AdminRequestError(404, "That account is not a member of this tenant.");
        await writePlatformAudit(user.id, "platform.user.membership_status_changed", "organization_membership",
          `${organizationId}:${targetUserId}`, { status, targetUserId, organizationId }, organizationId);
        return { message: status === "active" ? "User membership reactivated." : "User access suspended for this tenant." };
      }

      if (value.action === "user.platform-admin.update") {
        const targetUserId = positiveId(value.userId);
        const makeAdmin = value.isPlatformAdmin;
        if (!targetUserId || typeof makeAdmin !== "boolean") {
          throw new AdminRequestError(400, "Choose an account and a valid Super Admin status.");
        }
        if (!makeAdmin && targetUserId === user.id) {
          throw new AdminRequestError(409, "You cannot revoke your own Super Admin access.");
        }

        await saasQuery("SELECT pg_advisory_xact_lock($1)", [781_443_292]);
        const target = await saasQuery<{
          id: string;
          email: string;
          email_verified_at: Date | null;
        }>(
          "SELECT id, email, email_verified_at FROM users WHERE id = $1 FOR UPDATE",
          [targetUserId]
        );
        if (!target.rowCount) throw new AdminRequestError(404, "User account not found.");
        if (makeAdmin && !target.rows[0].email_verified_at) {
          throw new AdminRequestError(409, "Verify this user’s email before granting Super Admin access.");
        }

        if (makeAdmin) {
          const granted = await saasQuery(
            "INSERT INTO platform_admins(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
            [targetUserId]
          );
          if (granted.rowCount) {
            await writePlatformAudit(user.id, "platform.admin.granted", "platform_admin",
              String(targetUserId), { email: target.rows[0].email });
          }
          return {
            message: granted.rowCount
              ? "Super Admin access granted."
              : "This user is already a Super Admin.",
          };
        }

        const currentAdmins = await saasQuery<{ count: string }>(
          "SELECT count(*) FROM platform_admins"
        );
        if (Number(currentAdmins.rows[0].count) <= 1) {
          throw new AdminRequestError(409, "The last Super Admin cannot be removed.");
        }
        const revoked = await saasQuery(
          "DELETE FROM platform_admins WHERE user_id = $1",
          [targetUserId]
        );
        if (revoked.rowCount) {
          await writePlatformAudit(user.id, "platform.admin.revoked", "platform_admin",
            String(targetUserId), { email: target.rows[0].email });
        }
        return {
          message: revoked.rowCount
            ? "Super Admin access revoked."
            : "This user is not a database Super Admin.",
        };
      }

      if (value.action === "plan.save") {
        const planId = value.planId === null || value.planId === undefined || value.planId === ""
          ? null
          : positiveId(value.planId);
        if (value.planId && !planId) throw new AdminRequestError(400, "Choose a valid plan.");
        const key = typeof value.key === "string" ? value.key.trim().toLowerCase() : "";
        const name = typeof value.name === "string" ? value.name.trim() : "";
        const description = typeof value.description === "string" ? value.description.trim() : "";
        const monthlyPrice = typeof value.monthlyPrice === "number" || typeof value.monthlyPrice === "string"
          ? Number(value.monthlyPrice)
          : Number.NaN;
        const yearlyPrice = value.yearlyPrice === null || value.yearlyPrice === ""
          ? null
          : typeof value.yearlyPrice === "number" || typeof value.yearlyPrice === "string"
            ? Number(value.yearlyPrice)
            : Number.NaN;
        const currency = typeof value.currency === "string" ? value.currency.trim().toUpperCase() : "";
        const featured = value.featured === true;
        const active = value.active === true;
        const sortOrder = Number(value.sortOrder);
        if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(key) || !name || name.length > 100 ||
            !Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 32767) {
          throw new AdminRequestError(400, "Enter a valid plan key, name, and sort order.");
        }
        if (!description || description.length > 500 || !validCurrency(currency) ||
            !validPriceAmount(monthlyPrice) ||
            (yearlyPrice !== null && !validPriceAmount(yearlyPrice))) {
          throw new AdminRequestError(400, "Enter valid public plan details and prices.");
        }
        if (!Array.isArray(value.features) || value.features.length !== featureKeys.length) {
          throw new AdminRequestError(400, "Submit all supported plan feature settings.");
        }
        const features = value.features.map((feature) => {
          if (!isRecord(feature) || typeof feature.key !== "string" ||
              !featureKeys.includes(feature.key) || typeof feature.enabled !== "boolean") {
            throw new AdminRequestError(400, "Enter valid plan feature settings.");
          }
          const limit = limitValue(feature.limit);
          if (limit === undefined) throw new AdminRequestError(400, "Feature limits must be positive whole numbers or unlimited.");
          return { key: feature.key, enabled: feature.enabled, limit };
        });
        if (new Set(features.map((feature) => feature.key)).size !== featureKeys.length) {
          throw new AdminRequestError(400, "Include each supported plan feature exactly once.");
        }
        const prices = Array.isArray(value.prices) ? value.prices : [];
        if (prices.length > 20) throw new AdminRequestError(400, "A plan can have up to 20 billing price mappings.");
        const parsedPrices = prices.map((price) => {
          if (!isRecord(price)) throw new AdminRequestError(400, "Enter valid billing price details.");
          const stripePriceId = typeof price.stripePriceId === "string" ? price.stripePriceId.trim() : "";
          const currency = typeof price.currency === "string" ? price.currency.trim().toUpperCase() : "";
          const interval = typeof price.interval === "string" ? price.interval : "";
          if (!/^price_[A-Za-z0-9]+$/.test(stripePriceId) || !/^[A-Z]{3}$/.test(currency) ||
              !["month", "year"].includes(interval)) {
            throw new AdminRequestError(400, "Each billing price requires a Stripe price ID, currency, and month/year interval.");
          }
          return { stripePriceId, currency, interval };
        });
        if (new Set(parsedPrices.map((price) => price.stripePriceId)).size !== parsedPrices.length) {
          throw new AdminRequestError(400, "Stripe price IDs must be unique within a plan.");
        }

        const savedPlan = await saasTransaction(async () => {
          let id: number;
          if (planId) {
            const updated = await saasQuery<{ id: string }>(
              `UPDATE plans
               SET key = $2, name = $3, active = $4, sort_order = $5, description = $6,
                   monthly_price = $7, yearly_price = $8, currency = $9, featured = $10
               WHERE id = $1 RETURNING id`,
              [planId, key, name, active, sortOrder, description, monthlyPrice, yearlyPrice, currency, featured]
            );
            if (!updated.rowCount) throw new AdminRequestError(404, "Plan not found.");
            id = planId;
          } else {
            const created = await saasQuery<{ id: string }>(
              `INSERT INTO plans(
                 key, name, active, sort_order, description, monthly_price, yearly_price, currency, featured
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
              [key, name, active, sortOrder, description, monthlyPrice, yearlyPrice, currency, featured]
            );
            id = Number(created.rows[0].id);
          }
          await saasQuery("DELETE FROM plan_features WHERE plan_id = $1", [id]);
          for (const feature of features) {
            await saasQuery(
              "INSERT INTO plan_features(plan_id, feature_key, enabled, limit_value) VALUES ($1, $2, $3, $4)",
              [id, feature.key, feature.enabled, feature.limit]
            );
          }
          await saasQuery("UPDATE billing_prices SET active = false WHERE plan_id = $1", [id]);
          for (const price of parsedPrices) {
            const existing = await saasQuery<{ plan_id: string }>(
              "SELECT plan_id FROM billing_prices WHERE stripe_price_id = $1 FOR UPDATE",
              [price.stripePriceId]
            );
            if (existing.rowCount && Number(existing.rows[0].plan_id) !== id) {
              throw new AdminRequestError(409, "That Stripe price ID is already mapped to another plan.");
            }
            if (existing.rowCount) {
              await saasQuery(
                `UPDATE billing_prices SET currency = $2, interval = $3, active = true
                 WHERE stripe_price_id = $1`,
                [price.stripePriceId, price.currency, price.interval]
              );
            } else {
              await saasQuery(
                `INSERT INTO billing_prices(plan_id, stripe_price_id, currency, interval, active)
                 VALUES ($1, $2, $3, $4, true)`,
                [id, price.stripePriceId, price.currency, price.interval]
              );
            }
          }
          return id;
        });

        await writePlatformAudit(user.id, planId ? "platform.plan.updated" : "platform.plan.created",
          "plan", String(savedPlan), {
            key, name, active, description, monthlyPrice, yearlyPrice, currency, featured,
            features, prices: parsedPrices,
          });
        return { message: "Plan saved.", planId: savedPlan };
      }

      throw new AdminRequestError(400, "That platform management action is not supported.");
    }));

    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof AdminRequestError) return fail(error.status, error.message);
    if (isPendingPlatformMigration(error)) {
      return fail(503, "Super Admin database migration is pending. Configure SAAS_MIGRATIONS_DATABASE_URL and run npm run db:migrate.");
    }
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return fail(409, "A plan with that key or Stripe price ID already exists.");
    }
    console.error("[saas super-admin POST] request failed:", error);
    return fail(500, "We could not save the platform changes.");
  }
}
