const databaseSetupMessage =
  "Account not created: the SaaS database is unavailable. Configure SAAS_DATABASE_URL in .env.local, create the SaaS PostgreSQL database, and run npm run db:migrate.";

function errorCodes(error: unknown): string[] {
  const codes: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && typeof current.code === "string") {
      codes.push(current.code);
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return codes;
}

export function saasDatabaseSetupError(error: unknown): string | null {
  const codes = errorCodes(error);
  if (
    codes.some((code) =>
      ["ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ETIMEDOUT", "ECONNRESET", "3D000", "28P01", "28000", "42P01"].includes(code)
    )
  ) {
    return databaseSetupMessage;
  }
  if (
    error instanceof Error &&
    error.message === "SAAS_DATABASE_URL is required for SaaS platform requests."
  ) {
    return databaseSetupMessage;
  }
  return null;
}
