import assert from "node:assert/strict";
import test from "node:test";
import { configuredSaasSuperAdminEmails, isConfiguredSaasSuperAdmin } from "@/lib/saas-platform-admin";

test("platform admin allowlist parses and normalizes verified email addresses", () => {
  const previous = process.env.SAAS_SUPER_ADMIN_EMAILS;
  process.env.SAAS_SUPER_ADMIN_EMAILS = " Admin@Example.com,second@example.test ,,";
  try {
    assert.deepEqual(
      [...configuredSaasSuperAdminEmails()].sort(),
      ["admin@example.com", "second@example.test"]
    );
    assert.equal(isConfiguredSaasSuperAdmin("ADMIN@example.com "), true);
    assert.equal(isConfiguredSaasSuperAdmin("other@example.com"), false);
  } finally {
    if (previous === undefined) delete process.env.SAAS_SUPER_ADMIN_EMAILS;
    else process.env.SAAS_SUPER_ADMIN_EMAILS = previous;
  }
});

test("an empty platform admin allowlist grants nobody access", () => {
  const previous = process.env.SAAS_SUPER_ADMIN_EMAILS;
  delete process.env.SAAS_SUPER_ADMIN_EMAILS;
  try {
    assert.equal(configuredSaasSuperAdminEmails().size, 0);
    assert.equal(isConfiguredSaasSuperAdmin("admin@example.com"), false);
  } finally {
    if (previous !== undefined) process.env.SAAS_SUPER_ADMIN_EMAILS = previous;
  }
});
