const databaseSetupMessage =
  "Account not created: the SaaS database is unavailable. Configure SAAS_DATABASE_URL in .env.local, create the SaaS PostgreSQL database, and run npm run db:migrate.";

export function saasDatabaseErrorCodes(error: unknown): string[] {
  const codes: string[] = [];
  const pending: unknown[] = [error];
  const seen = new Set<object>();
  while (pending.length && seen.size < 20) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    if ("code" in current && typeof current.code === "string") codes.push(current.code);
    if ("cause" in current) pending.push(current.cause);
    if (current instanceof AggregateError) pending.push(...current.errors);
    if ("errors" in current && Array.isArray(current.errors)) {
      pending.push(...current.errors);
    }
  }
  return codes;
}

export function saasDatabaseSetupError(error: unknown): string | null {
  const codes = saasDatabaseErrorCodes(error);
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

export function isSaasDatabaseConnectionError(error: unknown): boolean {
  return saasDatabaseErrorCodes(error).some((code) =>
    [
      "ECONNREFUSED",
      "ENOTFOUND",
      "EHOSTUNREACH",
      "ETIMEDOUT",
      "ECONNRESET",
      "EPIPE",
      "EAI_AGAIN",
      "ENETUNREACH",
      "57P03",
      "08000",
      "08001",
      "08003",
      "08004",
      "08006",
      "08007",
    ].includes(code)
  );
}
