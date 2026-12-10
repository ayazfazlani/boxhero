import { createHmac } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { withSaasTenant, saasQuery } from "@/lib/saas-db";
import { isSaasPlatformAdmin } from "@/lib/saas-platform-admin";
import { isSaasSessionVersionCurrent } from "@/lib/saas-password-reset";

const cookieName = "saas_session";
const sessionLifetimeSeconds = 60 * 60 * 12;

function sessionSecret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  }
  return new TextEncoder().encode(value);
}

export function assertSaasSessionConfiguration() {
  sessionSecret();
}

export function loginRateLimitHash(email: string) {
  return createHmac("sha256", sessionSecret())
    .update(email)
    .digest("hex");
}

export function saasEmailLookupHash(email: string) {
  return createHmac("sha256", sessionSecret())
    .update(`email:${email}`)
    .digest("hex");
}

export type SaasUser = {
  id: number;
  name: string;
  email: string;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  organization: {
    id: number;
    name: string;
    slug: string;
    business_category: string;
    default_currency: string;
    brand_logo_url: string | null;
    plan: string;
    subscription_status: string;
    trial_ends_at: string | null;
  };
  organizations: Array<{ id: number; name: string; slug: string }>;
  stores: Array<{
    id: number;
    name: string;
    slug: string;
    business_category: string;
    category_name: string;
    default_currency: string;
    permissions: string[];
  }>;
  organizationPermissions: string[];
  permissions: string[];
};

export function hasSaasPermission(
  user: SaasUser,
  permission: string,
  storeId?: number
) {
  if (storeId === undefined) return user.permissions.includes(permission);
  const store = user.stores.find((candidate) => candidate.id === storeId);
  return user.organizationPermissions.includes(permission) ||
    Boolean(store?.permissions.includes(permission));
}

export async function createSaasSession(userId: number, organizationId: number) {
  const sessionState = await saasQuery<{ session_version: number }>(
    "SELECT session_version FROM users WHERE id = $1",
    [userId]
  );
  const sessionVersion = sessionState.rows[0]?.session_version;
  if (!Number.isSafeInteger(sessionVersion) || Number(sessionVersion) < 0) {
    throw new Error("A valid SaaS account is required to create a session.");
  }
  const token = await new SignJWT({
    purpose: "saas",
    organizationId,
    sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuer("inventory-saas")
    .setAudience("inventory-saas")
    .setIssuedAt()
    .setExpirationTime(`${sessionLifetimeSeconds}s`)
    .sign(sessionSecret());

  const cookieStore = await cookies();
  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });
}

export async function clearSaasSession() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export const currentSaasUser = cache(async function currentSaasUser(): Promise<SaasUser | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;

  let userId: number;
  let organizationId: number;
  let sessionVersion: unknown;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), {
      issuer: "inventory-saas",
      audience: "inventory-saas",
    });
    userId = Number(payload.sub);
    organizationId = Number(payload.organizationId);
    if (
      payload.purpose !== "saas" ||
      !Number.isSafeInteger(userId) || userId < 1 ||
      !Number.isSafeInteger(organizationId) || organizationId < 1
    ) {
      return null;
    }
    sessionVersion = payload.sessionVersion;
  } catch {
    return null;
  }

  return withSaasTenant(organizationId, userId, async () => {
    const profile = await saasQuery<{
      id: string;
      name: string;
      email: string;
      session_version: number;
      organization_name: string;
      organization_slug: string;
      business_category: string;
      default_currency: string;
      brand_logo_url: string | null;
      plan: string;
      subscription_status: string;
      trial_ends_at: Date | null;
      email_verified_at: Date | null;
      is_platform_admin: boolean;
    }>(
      `SELECT u.id, u.name, u.email, u.email_verified_at, u.session_version,
              o.name AS organization_name,
              o.slug AS organization_slug, o.business_category,
              o.default_currency, o.brand_logo_url, p.key AS plan, s.status AS subscription_status,
              s.current_period_end AS trial_ends_at,
              EXISTS (SELECT 1 FROM platform_admins WHERE user_id = u.id) AS is_platform_admin
       FROM users u
       JOIN organization_memberships om
         ON om.user_id = u.id AND om.organization_id = $2 AND om.status = 'active'
       JOIN organizations o ON o.id = om.organization_id
       JOIN subscriptions s ON s.organization_id = o.id
       JOIN plans p ON p.id = s.plan_id
       WHERE u.id = $1 AND o.status = 'active'`,
      [userId, organizationId]
    );
    const account = profile.rows[0];
    if (
      !account ||
      !isSaasSessionVersionCurrent(sessionVersion, Number(account.session_version))
    ) {
      return null;
    }

    const [stores, organizationPermissions, organizations] = await Promise.all([
      saasQuery<{
        id: string;
        name: string;
        slug: string;
        business_category: string;
        category_name: string;
        default_currency: string;
        permissions: string[];
      }>(
        `SELECT st.id, st.name, st.slug, st.business_category,
                COALESCE(st.category_name, 'Other') AS category_name, st.default_currency,
                COALESCE((
                  SELECT array_agg(DISTINCT permission.key ORDER BY permission.key)
                  FROM store_memberships store_membership
                  LEFT JOIN membership_roles membership_role
                    ON membership_role.organization_id = store_membership.organization_id
                   AND membership_role.user_id = store_membership.user_id
                  JOIN role_permissions role_permission
                    ON role_permission.organization_id = store_membership.organization_id
                   AND role_permission.role_id IN (
                     store_membership.role_id,
                     membership_role.role_id
                   )
                  JOIN permissions permission ON permission.id = role_permission.permission_id
                  WHERE store_membership.organization_id = st.organization_id
                    AND store_membership.store_id = st.id
                    AND store_membership.user_id = $2
                ), ARRAY[]::text[]) AS permissions
         FROM stores st
         JOIN store_memberships sm
           ON sm.organization_id = st.organization_id
          AND sm.store_id = st.id
          AND sm.user_id = $2
         WHERE st.organization_id = $1 AND st.status = 'active'
         ORDER BY st.id`,
        [organizationId, userId]
      ),
      saasQuery<{ key: string }>(
        `SELECT DISTINCT p.key
         FROM membership_roles mr
         JOIN role_permissions rp
           ON rp.organization_id = mr.organization_id AND rp.role_id = mr.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE mr.organization_id = $1 AND mr.user_id = $2
         ORDER BY p.key`,
        [organizationId, userId]
      ),
      saasQuery<{ id: string; name: string; slug: string }>(
        `SELECT o.id, o.name, o.slug
         FROM organizations o
         JOIN organization_memberships om ON om.organization_id = o.id
         WHERE om.user_id = $1 AND om.status = 'active' AND o.status = 'active'
         ORDER BY om.created_at, o.id`,
        [userId]
      ),
    ]);

    const storeList = stores.rows.map((store) => ({
      ...store,
      id: Number(store.id),
      permissions: store.permissions ?? [],
    }));
    const permissions = [...new Set([
      ...organizationPermissions.rows.map((permission) => permission.key),
      ...storeList.flatMap((store) => store.permissions),
    ])].sort();

    return {
      id: Number(account.id),
      name: account.name,
      email: account.email,
      emailVerified: Boolean(account.email_verified_at),
      isPlatformAdmin: isSaasPlatformAdmin(
        account.email,
        Boolean(account.email_verified_at),
        account.is_platform_admin
      ),
      organization: {
        id: organizationId,
        name: account.organization_name,
        slug: account.organization_slug,
        business_category: account.business_category,
        default_currency: account.default_currency,
        brand_logo_url: account.brand_logo_url,
        plan: account.plan,
        subscription_status: account.subscription_status,
        trial_ends_at: account.trial_ends_at?.toISOString() ?? null,
      },
      organizations: organizations.rows.map((organization) => ({
        ...organization,
        id: Number(organization.id),
      })),
      stores: storeList,
      organizationPermissions: organizationPermissions.rows.map((permission) => permission.key),
      permissions,
    };
  });
});
