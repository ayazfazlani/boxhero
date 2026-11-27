import { saasQuery } from "@/lib/saas-db";

export type AssignTenantAccessResult = {
  organizationId: number;
  roleId: number;
  roleName: string;
  permissionKeys: string[];
  storesLinked: number;
  subscriptionCreated: boolean;
};

/**
 * Ensures an organization has the default Owner role, active owner membership,
 * store memberships for all its stores, and the requested (or all) permissions.
 * Must be called inside a `saasTransaction` (with platform admin or tenant context).
 */
export async function assignTenantDefaultAccess(
  organizationId: number,
  requestedPermissions?: string[]
): Promise<AssignTenantAccessResult> {
  await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [String(organizationId)]);

  const orgResult = await saasQuery<{ id: string; owner_user_id: string }>(
    "SELECT id, owner_user_id FROM organizations WHERE id = $1 FOR UPDATE",
    [organizationId]
  );
  if (!orgResult.rowCount) {
    throw new Error("Tenant not found.");
  }
  const ownerUserId = Number(orgResult.rows[0].owner_user_id);

  // 1. Ensure the owner has an active organization membership
  await saasQuery(
    `INSERT INTO organization_memberships(organization_id, user_id, status)
     VALUES ($1, $2, 'active')
     ON CONFLICT (organization_id, user_id) DO UPDATE SET status = 'active'`,
    [organizationId, ownerUserId]
  );

  // 2. Ensure the default Owner role exists for this organization
  const roleResult = await saasQuery<{ id: string; name: string }>(
    `INSERT INTO roles(organization_id, name, description)
     VALUES ($1, 'Owner', 'Full access to this organization')
     ON CONFLICT (organization_id, name) DO UPDATE
       SET description = COALESCE(roles.description, EXCLUDED.description)
     RETURNING id, name`,
    [organizationId]
  );
  const roleId = Number(roleResult.rows[0].id);
  const roleName = roleResult.rows[0].name;

  // 3. Resolve permissions to assign (all permissions if none specified)
  let permissionKeys: string[];
  if (requestedPermissions && requestedPermissions.length > 0) {
    const valid = await saasQuery<{ key: string }>(
      "SELECT key FROM permissions WHERE key = ANY($1::text[]) ORDER BY key",
      [requestedPermissions]
    );
    permissionKeys = valid.rows.map((row) => row.key);
    if (permissionKeys.length !== requestedPermissions.length) {
      throw new Error("Choose valid permissions.");
    }
  } else if (requestedPermissions && requestedPermissions.length === 0) {
    permissionKeys = [];
  } else {
    const allPerms = await saasQuery<{ key: string }>("SELECT key FROM permissions ORDER BY key");
    permissionKeys = allPerms.rows.map((row) => row.key);
  }

  // 4. Sync role_permissions for the Owner role
  await saasQuery(
    "DELETE FROM role_permissions WHERE organization_id = $1 AND role_id = $2",
    [organizationId, roleId]
  );
  if (permissionKeys.length > 0) {
    await saasQuery(
      `INSERT INTO role_permissions(organization_id, role_id, permission_id)
       SELECT $1, $2, p.id FROM permissions p WHERE p.key = ANY($3::text[])
       ON CONFLICT (organization_id, role_id, permission_id) DO NOTHING`,
      [organizationId, roleId, permissionKeys]
    );
  }

  // 5. Link owner to the Owner role in membership_roles
  await saasQuery(
    `INSERT INTO membership_roles(organization_id, user_id, role_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (organization_id, user_id, role_id) DO NOTHING`,
    [organizationId, ownerUserId, roleId]
  );

  // 6. Link owner to all stores in this organization
  const storeLinkResult = await saasQuery(
    `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
     SELECT $1, s.id, $2, $3
     FROM stores s
     WHERE s.organization_id = $1
     ON CONFLICT (organization_id, store_id, user_id) DO UPDATE
       SET role_id = COALESCE(store_memberships.role_id, EXCLUDED.role_id)`,
    [organizationId, ownerUserId, roleId]
  );

  // 7. Ensure a subscription row exists (defaulting to starter/trialing if missing)
  const existingSub = await saasQuery<{ id: string }>(
    "SELECT id FROM subscriptions WHERE organization_id = $1",
    [organizationId]
  );
  let subscriptionCreated = false;
  if (!existingSub.rowCount) {
    const insertedSub = await saasQuery(
      `INSERT INTO subscriptions(
         organization_id, plan_id, status, current_period_start, current_period_end
       )
       SELECT $1, id, 'trialing', now(), now() + interval '14 days'
       FROM plans WHERE key = 'starter' AND active = true
       ON CONFLICT (organization_id) DO NOTHING`,
      [organizationId]
    );
    subscriptionCreated = (insertedSub.rowCount ?? 0) > 0;
  }

  return {
    organizationId,
    roleId,
    roleName,
    permissionKeys,
    storesLinked: storeLinkResult.rowCount ?? 0,
    subscriptionCreated,
  };
}
