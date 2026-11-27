import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredSaasSuperAdminEmails,
  isConfiguredSaasSuperAdmin,
  isSaasPlatformAdmin,
} from "@/lib/saas-platform-admin";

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

test("development admin access uses the email allowlist", () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousAdmins = process.env.SAAS_SUPER_ADMIN_EMAILS;
  Reflect.set(process.env, "NODE_ENV", "development");
  process.env.SAAS_SUPER_ADMIN_EMAILS = "admin@example.com";
  try {
    assert.equal(isSaasPlatformAdmin("ADMIN@example.com", true, false), true);
    assert.equal(isSaasPlatformAdmin("other@example.com", true, true), false);
    assert.equal(isSaasPlatformAdmin("admin@example.com", false, true), false);
  } finally {
    if (previousEnvironment === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", previousEnvironment);
    if (previousAdmins === undefined) delete process.env.SAAS_SUPER_ADMIN_EMAILS;
    else process.env.SAAS_SUPER_ADMIN_EMAILS = previousAdmins;
  }
});

test("production admin access uses verified database assignments only", () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousAdmins = process.env.SAAS_SUPER_ADMIN_EMAILS;
  Reflect.set(process.env, "NODE_ENV", "production");
  process.env.SAAS_SUPER_ADMIN_EMAILS = "admin@example.com";
  try {
    assert.equal(isSaasPlatformAdmin("admin@example.com", true, false), false);
    assert.equal(isSaasPlatformAdmin("other@example.com", true, true), true);
    assert.equal(isSaasPlatformAdmin("other@example.com", false, true), false);
  } finally {
    if (previousEnvironment === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", previousEnvironment);
    if (previousAdmins === undefined) delete process.env.SAAS_SUPER_ADMIN_EMAILS;
    else process.env.SAAS_SUPER_ADMIN_EMAILS = previousAdmins;
  }
});
