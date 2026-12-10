import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import {
  saasQuery,
  saasTransaction,
} from "@/lib/saas-db";
import {
  businessCategories,
  type BusinessCategory,
} from "@/lib/saas-categories";

export { businessCategories };
export type { BusinessCategory };

const categoryLabels: Record<BusinessCategory, string> = {
  general_retail: "General retail",
  clothing: "Clothing & fashion",
  electronics: "Electronics",
  mobile: "Mobile shop & services",
  pharmacy: "Pharmacy",
  hotel: "Hotel & hospitality",
  other: "Other",
};

export type OnboardingInput = {
  ownerName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  organizationName: string;
  storeName: string;
  tenantSubdomain: string;
  category: BusinessCategory;
  currency: string;
  countryCode: string;
  whatsappPhone: string | null;
  province?: string | null;
  city?: string | null;
  area?: string | null;
  timezone?: string;
};

export class OnboardingError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "OnboardingError";
  }
}

function requiredText(value: unknown, label: string, maximum = 160): string {
  if (typeof value !== "string") {
    throw new OnboardingError(`${label} is required.`, 400);
  }
  const result = value.trim();
  if (!result || result.length > maximum) {
    throw new OnboardingError(
      `${label} must be between 1 and ${maximum} characters.`,
      400
    );
  }
  return result;
}

function optionalText(value: unknown, label: string, maximum = 120): string | null {
  if (value === undefined || value === null || value === "") return null;
  return requiredText(value, label, maximum);
}

export function parseOnboardingInput(value: unknown): OnboardingInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new OnboardingError("Enter valid account and store details.", 400);
  }
  const body = value as Record<string, unknown>;
  const ownerName = requiredText(body.ownerName, "Your name");
  const email = requiredText(body.email, "Email address", 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const passwordConfirmation =
    typeof body.passwordConfirmation === "string" ? body.passwordConfirmation : "";
  const tenantSubdomain =
    typeof body.tenantSubdomain === "string"
      ? body.tenantSubdomain.trim().toLowerCase()
      : "";
  const organizationName = tenantSubdomain
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  const storeName = organizationName;
  const category = body.category ?? "general_retail";
  const currency =
    typeof body.currency === "string" ? body.currency.toUpperCase() : "USD";
  const countryCode =
    typeof body.countryCode === "string" ? body.countryCode.toUpperCase() : "US";
  const whatsappCountryCode =
    typeof body.whatsappCountryCode === "string"
      ? body.whatsappCountryCode.trim()
      : "";
  const whatsappNumber =
    typeof body.whatsappNumber === "string" ? body.whatsappNumber.trim() : "";
  const whatsappDigits = whatsappNumber.replace(/\D/g, "");
  let whatsappPhone: string | null = null;
  const timezone =
    body.timezone === undefined
      ? "UTC"
      : requiredText(body.timezone, "Timezone", 64);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new OnboardingError("Enter a valid email address.", 400);
  }
  if (password.length < 8 || password.length > 128) {
    throw new OnboardingError("Password must contain 8–128 characters.", 400);
  }
  if (password !== passwordConfirmation) {
    throw new OnboardingError("Passwords do not match.", 400);
  }
  if (
    tenantSubdomain.length < 3 ||
    tenantSubdomain.length > 32 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantSubdomain)
  ) {
    throw new OnboardingError(
      "Tenant subdomain must be 3–32 characters using lowercase letters, numbers, and single hyphens.",
      400
    );
  }
  if (new Set([
    "account", "accounts", "admin", "api", "app", "auth", "billing", "cdn",
    "dashboard", "help", "login", "mail", "public", "register", "root",
    "saas", "static", "status", "store", "stores", "support", "www",
  ]).has(tenantSubdomain)) {
    throw new OnboardingError("That tenant subdomain is reserved. Choose another.", 400);
  }
  if (!businessCategories.includes(category as BusinessCategory)) {
    throw new OnboardingError("Choose a supported business category.", 400);
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new OnboardingError("Choose a valid three-letter currency code.", 400);
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new OnboardingError("Choose a valid two-letter country code.", 400);
  }
  if (whatsappNumber) {
    if (!/^\+\d{1,4}$/.test(whatsappCountryCode)) {
      throw new OnboardingError("Choose a WhatsApp country calling code.", 400);
    }
    if (!/^[\d\s().-]+$/.test(whatsappNumber)) {
      throw new OnboardingError("Enter a valid WhatsApp number.", 400);
    }
    whatsappPhone = `${whatsappCountryCode}${whatsappDigits}`;
    if (!/^\+\d{8,15}$/.test(whatsappPhone)) {
      throw new OnboardingError(
        "WhatsApp number must contain 8–15 digits including the country calling code.",
        400
      );
    }
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    throw new OnboardingError("Choose a valid timezone.", 400);
  }

  return {
    ownerName,
    email,
    password,
    passwordConfirmation,
    organizationName,
    storeName,
    tenantSubdomain,
    category: category as BusinessCategory,
    currency,
    countryCode,
    whatsappPhone,
    province: optionalText(body.province, "Province"),
    city: optionalText(body.city, "City"),
    area: optionalText(body.area, "Area"),
    timezone,
  };
}

export function postgresErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function postgresConstraint(error: unknown): string | undefined {
  if (error && typeof error === "object" && "constraint" in error) {
    const constraint = error.constraint;
    return typeof constraint === "string" ? constraint : undefined;
  }
  return undefined;
}

export async function createSaasAccount(input: OnboardingInput) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  const activateForDevelopment = process.env.NODE_ENV !== "production";
  const verificationToken = randomBytes(32).toString("base64url");
  const verificationTokenHash = createHash("sha256")
    .update(verificationToken)
    .digest("hex");
  const organizationSlug = input.tenantSubdomain;
  const storeSlug = input.tenantSubdomain;

  try {
    return await saasTransaction(async () => {
      const owner = await saasQuery<{ id: string }>(
        `INSERT INTO users(name, email, password, email_verified_at, whatsapp_phone)
         VALUES ($1, $2, $3, CASE WHEN $4 THEN now() ELSE NULL END, $5)
         RETURNING id`,
        [
          input.ownerName,
          input.email,
          passwordHash,
          activateForDevelopment,
          input.whatsappPhone,
        ]
      );
      const userId = Number(owner.rows[0].id);
      const sequence = await saasQuery<{ id: string }>(
        "SELECT nextval(pg_get_serial_sequence('organizations', 'id')) AS id"
      );
      const organizationId = Number(sequence.rows[0].id);

      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [
        String(organizationId),
      ]);
      await saasQuery(
        `INSERT INTO organizations(
           id, owner_user_id, name, slug, business_category, category_name,
           default_currency, timezone
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          organizationId,
          userId,
          input.organizationName,
          organizationSlug,
          input.category,
          categoryLabels[input.category] ?? "Other",
          input.currency,
          input.timezone,
        ]
      );
      await saasQuery(
        `INSERT INTO organization_memberships(organization_id, user_id)
         VALUES ($1, $2)`,
        [organizationId, userId]
      );

      const role = await saasQuery<{ id: string }>(
        `INSERT INTO roles(organization_id, name, description)
         VALUES ($1, 'Owner', 'Full access to this organization')
         RETURNING id`,
        [organizationId]
      );
      const roleId = Number(role.rows[0].id);
      const viewerRole = await saasQuery<{ id: string }>(
        `INSERT INTO roles(organization_id, name, description)
         VALUES ($1, 'Viewer', 'Read-only access to stores, products, inventory, and orders')
         RETURNING id`,
        [organizationId]
      );
      const viewerRoleId = Number(viewerRole.rows[0].id);

      const store = await saasQuery<{ id: string }>(
        `INSERT INTO stores(
           organization_id, name, slug, business_category, category_name, default_currency
         ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          organizationId,
          input.storeName,
          storeSlug,
          input.category,
          categoryLabels[input.category] ?? "Other",
          input.currency,
        ]
      );
      const storeId = Number(store.rows[0].id);
      const location = await saasQuery<{ id: string }>(
        `INSERT INTO store_locations(
           organization_id, store_id, name, country_code, province, city, area,
           timezone, is_default
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
         RETURNING id`,
        [
          organizationId,
          storeId,
          "Main location",
          input.countryCode,
          input.province,
          input.city,
          input.area,
          input.timezone,
        ]
      );

      await saasQuery(
        `INSERT INTO membership_roles(organization_id, user_id, role_id)
         VALUES ($1, $2, $3)`,
        [organizationId, userId, roleId]
      );
      await saasQuery(
        `INSERT INTO store_memberships(organization_id, store_id, user_id, role_id)
         VALUES ($1, $2, $3, $4)`,
        [organizationId, storeId, userId, roleId]
      );
      await saasQuery(
        `INSERT INTO role_permissions(organization_id, role_id, permission_id)
         SELECT $1, $2, id FROM permissions`,
        [organizationId, roleId]
      );
      await saasQuery(
        `INSERT INTO role_permissions(organization_id, role_id, permission_id)
         SELECT $1, $2, id FROM permissions
         WHERE key = ANY($3::text[])`,
        [organizationId, viewerRoleId, ["stores.read", "catalog.read", "inventory.read", "orders.read"]]
      );
      const subscription = await saasQuery(
        `INSERT INTO subscriptions(
           organization_id, plan_id, status, current_period_start, current_period_end
         )
         SELECT $1, id, $2,
                CASE WHEN $2 = 'trialing' THEN now() END,
                CASE WHEN $2 = 'trialing' THEN now() + interval '14 days' END
           FROM plans WHERE key = 'starter' AND active = true`,
        [organizationId, activateForDevelopment ? "trialing" : "incomplete"]
      );
      if (subscription.rowCount !== 1) {
        throw new Error("The Starter plan is not configured in the SaaS database.");
      }
      await saasQuery(
        `UPDATE users SET current_team_id = $1 WHERE id = $2`,
        [storeId, userId]
      );
      if (!activateForDevelopment) {
        await saasQuery(
          `INSERT INTO saas_email_verification_tokens(user_id, token_hash, expires_at)
           VALUES ($1, $2, $3)`,
          [
            userId,
            verificationTokenHash,
            new Date(Date.now() + 24 * 60 * 60 * 1000),
          ]
        );
      }

      return {
        userId,
        organizationId,
        storeId,
        locationId: Number(location.rows[0].id),
        tenantSubdomain: organizationSlug,
        verificationRequired: !activateForDevelopment,
        verificationToken,
      };
    });
  } catch (error) {
    if (
      postgresErrorCode(error) === "23505" &&
      postgresConstraint(error) === "users_email_lower_uq"
    ) {
      throw new OnboardingError(
        "An account already exists for that email address.",
        409
      );
    }
    if (
      postgresErrorCode(error) === "23505" &&
      postgresConstraint(error) === "organizations_slug_key"
    ) {
      throw new OnboardingError(
        "That tenant subdomain is already taken. Choose another.",
        409
      );
    }

    throw error;
  }
}

export async function issueSaasEmailVerification(email: string) {
  const userResult = await saasQuery<{ id: string; email_verified_at: Date | null }>(
    "SELECT id, email_verified_at FROM users WHERE lower(email) = $1",
    [email]
  );
  const user = userResult.rows[0];
  if (!user || user.email_verified_at) return null;

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await saasQuery(
    `INSERT INTO saas_email_verification_tokens(user_id, token_hash, expires_at, created_at, used_at)
     VALUES ($1, $2, $3, now(), NULL)
     ON CONFLICT (user_id) DO UPDATE
     SET token_hash = EXCLUDED.token_hash,
         expires_at = EXCLUDED.expires_at,
         created_at = now(),
         used_at = NULL`,
    [Number(user.id), tokenHash, new Date(Date.now() + 24 * 60 * 60 * 1000)]
  );
  return token;
}

export async function verifySaasEmail(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return saasTransaction(async () => {
    const result = await saasQuery<{ user_id: string }>(
      `SELECT user_id FROM saas_email_verification_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [tokenHash]
    );
    const row = result.rows[0];
    if (!row) return false;
    const userId = Number(row.user_id);
    const updatedUser = await saasQuery(
      `UPDATE users SET email_verified_at = now()
       WHERE id = $1 AND email_verified_at IS NULL`,
      [userId]
    );
    if (updatedUser.rowCount !== 1) return false;
    const marked = await saasQuery(
      `UPDATE saas_email_verification_tokens SET used_at = now()
       WHERE user_id = $1 AND token_hash = $2 AND used_at IS NULL`,
      [userId, tokenHash]
    );
    if (marked.rowCount !== 1) return false;

    await saasQuery("SELECT set_config('app.user_id', $1, true)", [
      String(userId),
    ]);
    const memberships = await saasQuery<{ organization_id: string }>(
      `SELECT organization_id FROM organization_memberships
       WHERE user_id = $1 AND status = 'active'`,
      [userId]
    );
    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + 14 * 24 * 60 * 60 * 1000);
    for (const membership of memberships.rows) {
      const organizationId = Number(membership.organization_id);
      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [
        String(organizationId),
      ]);
      await saasQuery(
        `UPDATE subscriptions
         SET status = 'trialing', current_period_start = $2,
             current_period_end = $3, updated_at = now()
         WHERE organization_id = $1 AND status = 'incomplete'`,
        [organizationId, periodStart, periodEnd]
      );
    }
    return true;
  });
}
