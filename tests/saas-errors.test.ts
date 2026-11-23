import assert from "node:assert/strict";
import test from "node:test";
import { saasDatabaseSetupError } from "@/lib/saas-errors";

test("signup reports when the SaaS database URL is not configured", () => {
  const error = new Error(
    "SAAS_DATABASE_URL is required for SaaS platform requests."
  );
  assert.match(saasDatabaseSetupError(error) ?? "", /Account not created/);
  assert.match(saasDatabaseSetupError(error) ?? "", /SAAS_DATABASE_URL/);
});

test("signup explains when the configured database or migrations are unavailable", () => {
  for (const code of ["ECONNREFUSED", "3D000", "28P01", "42P01"]) {
    const error = Object.assign(new Error("database connection failed"), { code });
    assert.match(saasDatabaseSetupError(error) ?? "", /Account not created/);
  }
});

test("unrelated server failures do not get misreported as database setup issues", () => {
  assert.equal(
    saasDatabaseSetupError(new Error("unexpected internal failure")),
    null
  );
});
