import { createHash } from "node:crypto";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const resetTokenPattern = /^[A-Za-z0-9_-]{32,200}$/;

export function parseSaasPasswordResetEmail(
  body: unknown
): string | null {
  if (!body || typeof body !== "object" || Array.isArray(body) || !("email" in body)) {
    return null;
  }
  const email = body.email;
  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  return normalized.length <= 254 && emailPattern.test(normalized)
    ? normalized
    : null;
}

export function parseSaasPasswordResetSubmission(
  body: unknown
): { token: string; password: string } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const fields = body as Record<string, unknown>;
  const token = typeof fields.token === "string" ? fields.token : "";
  const password = typeof fields.password === "string" ? fields.password : "";
  const confirmation =
    typeof fields.passwordConfirmation === "string"
      ? fields.passwordConfirmation
      : "";
  if (
    !resetTokenPattern.test(token) ||
    password.length < 8 ||
    password.length > 128 ||
    password !== confirmation
  ) {
    return null;
  }
  return { token, password };
}

export function hashSaasPasswordResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isSaasSessionVersionCurrent(
  tokenVersion: unknown,
  currentVersion: number
): boolean {
  const version = tokenVersion === undefined ? 0 : tokenVersion;
  return (
    typeof version === "number" &&
    Number.isSafeInteger(version) &&
    version >= 0 &&
    Number.isSafeInteger(currentVersion) &&
    currentVersion >= 0 &&
    version === currentVersion
  );
}
