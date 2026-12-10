import assert from "node:assert/strict";
import test from "node:test";
import { hasSaasPermission, type SaasUser } from "@/lib/saas-auth";

const user: SaasUser = {
  id: 8,
  name: "Team member",
  email: "member@example.test",
  emailVerified: true,
  isPlatformAdmin: false,
  organization: {
    id: 4,
    name: "Example",
    slug: "example",
    business_category: "general_retail",
    default_currency: "USD",
    brand_logo_url: null,
    plan: "starter",
    subscription_status: "active",
    trial_ends_at: null,
  },
  organizations: [{ id: 4, name: "Example", slug: "example" }],
  stores: [
    { id: 11, name: "North", slug: "north", business_category: "general_retail", category_name: "General retail", default_currency: "USD", permissions: ["inventory.manage"] },
    { id: 12, name: "South", slug: "south", business_category: "general_retail", category_name: "General retail", default_currency: "USD", permissions: ["inventory.read"] },
  ],
  organizationPermissions: ["team.manage"],
  permissions: ["inventory.manage", "inventory.read", "team.manage"],
};

test("store permissions apply only to the assigned store", () => {
  assert.equal(hasSaasPermission(user, "inventory.manage", 11), true);
  assert.equal(hasSaasPermission(user, "inventory.manage", 12), false);
  assert.equal(hasSaasPermission(user, "inventory.manage", 99), false);
});

test("organization permissions apply to each assigned store", () => {
  assert.equal(hasSaasPermission(user, "team.manage", 11), true);
  assert.equal(hasSaasPermission(user, "team.manage", 12), true);
  assert.equal(hasSaasPermission(user, "team.manage"), true);
});
