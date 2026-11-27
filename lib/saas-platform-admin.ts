import { saasQuery, withSaasUser } from "@/lib/saas-db";

export function configuredSaasSuperAdminEmails() {
  return new Set(
    (process.env.SAAS_SUPER_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLocaleLowerCase())
      .filter(Boolean)
  );
}

export function isConfiguredSaasSuperAdmin(email: string) {
  return configuredSaasSuperAdminEmails().has(email.trim().toLocaleLowerCase());
}

export function isDevelopmentSaasSuperAdmin(email: string) {
  const isDev = (process.env.NODE_ENV || "").toLowerCase() === "development";
  return isDev && isConfiguredSaasSuperAdmin(email);
}

export function isSaasPlatformAdmin(
  email: string,
  emailVerified: boolean,
  isDatabaseAdmin: boolean
) {
  if (!emailVerified) return false;
  const isDev = (process.env.NODE_ENV || "").toLowerCase() === "development";
  return isDev
    ? isConfiguredSaasSuperAdmin(email)
    : isDatabaseAdmin;
}

export async function withSaasPlatformAdmin<T>(
  userId: number,
  fn: () => Promise<T> | T
): Promise<T> {
  return withSaasUser(userId, async () => {
    const user = await saasQuery<{
      email: string;
      email_verified_at: Date | null;
      is_platform_admin: boolean;
    }>(
      `SELECT email, email_verified_at,
              EXISTS (SELECT 1 FROM platform_admins WHERE user_id = users.id) AS is_platform_admin
       FROM users WHERE id = $1`,
      [userId]
    );
    const account = user.rows[0];
    if (!account || !isSaasPlatformAdmin(
      account.email,
      Boolean(account.email_verified_at),
      account.is_platform_admin
    )) {
      throw new Error("Platform administrator access is not configured for this verified account.");
    }

    await saasQuery("SELECT set_config('app.platform_admin_id', $1, true)", [String(userId)]);
    if (isDevelopmentSaasSuperAdmin(account.email)) {
      await saasQuery(
        "INSERT INTO platform_admins(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
        [userId]
      );
    }
    return await fn();
  });
}
