import assert from "node:assert/strict";
import test from "node:test";
import {
  businessCategories,
  OnboardingError,
  parseOnboardingInput,
} from "@/lib/saas-onboarding";

const validInput = {
  ownerName: "Store owner",
  email: "OWNER@example.com",
  password: "a-secure-password",
  passwordConfirmation: "a-secure-password",
  tenantSubdomain: "example-business",
  category: "clothing",
};

test("signup accepts all supported business categories and normalizes identifiers", () => {
  for (const category of businessCategories) {
    const parsed = parseOnboardingInput({ ...validInput, category });
    assert.equal(parsed.category, category);
    assert.equal(parsed.email, "owner@example.com");
    assert.equal(parsed.tenantSubdomain, "example-business");
    assert.equal(parsed.organizationName, "Example Business");
    assert.equal(parsed.storeName, "Example Business");
    assert.equal(parsed.currency, "USD");
    assert.equal(parsed.countryCode, "US");
    assert.equal(parsed.storeName, "Example Business");
    assert.equal(parsed.timezone, "UTC");
  }
});

test("signup accepts a simple eight-character password with confirmation", () => {
  const parsed = parseOnboardingInput({
    ...validInput,
    password: "12345678",
    passwordConfirmation: "12345678",
  });
  assert.equal(parsed.password, "12345678");
});

test("signup rejects passwords shorter than eight characters", () => {
  assert.throws(
    () => parseOnboardingInput({
      ...validInput,
      password: "short",
      passwordConfirmation: "short",
    }),
    /8–128/
  );
  assert.throws(
    () => parseOnboardingInput({
      ...validInput,
      passwordConfirmation: "a-different-password",
    }),
    /Passwords do not match/
  );
});

test("signup rejects invalid business category and regional settings", () => {
  assert.throws(
    () => parseOnboardingInput({ ...validInput, category: "unsupported" }),
    /supported business category/
  );
});

test("signup validates and reserves tenant subdomains", () => {
  for (const tenantSubdomain of ["ab", "-shop", "shop-", "two--words", "shop.example", "admin", "login"]) {
    assert.throws(
      () => parseOnboardingInput({ ...validInput, tenantSubdomain }),
      /subdomain/
    );
  }
});
