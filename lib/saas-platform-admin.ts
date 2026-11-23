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

export async function withSaasPlatformAdmin<T>(
  userId: number,
  fn: () => Promise<T> | T
): Promise<T> {
  return withSaasUser(userId, async () => {
    const user = await saasQuery<{ email: string; email_verified_at: Date | null }>(
      "SELECT email, email_verified_at FROM users WHERE id = $1",
      [userId]
    );
    const account = user.rows[0];
    if (!account?.email_verified_at || !isConfiguredSaasSuperAdmin(account.email)) {
      throw new Error("Platform administrator access is not configured for this verified account.");
    }

    await saasQuery("SELECT set_config('app.platform_admin_id', $1, true)", [String(userId)]);
    await saasQuery(
      "INSERT INTO platform_admins(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
      [userId]
    );
    return await fn();
  });
}
