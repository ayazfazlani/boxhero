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

test("signup accepts an optional WhatsApp number and normalizes it with its country code", () => {
  const withoutNumber = parseOnboardingInput(validInput);
  assert.equal(withoutNumber.whatsappPhone, null);

  const withNumber = parseOnboardingInput({
    ...validInput,
    whatsappCountryCode: "+92",
    whatsappNumber: "300 123-4567",
  });
  assert.equal(withNumber.whatsappPhone, "+923001234567");
});

test("signup rejects a WhatsApp number without a valid country code or number format", () => {
  assert.throws(
    () => parseOnboardingInput({ ...validInput, whatsappNumber: "3001234567" }),
    /country calling code/
  );
  assert.throws(
    () => parseOnboardingInput({
      ...validInput,
      whatsappCountryCode: "+92",
      whatsappNumber: "support3001234567",
    }),
    /valid WhatsApp number/
  );
  assert.throws(
    () => parseOnboardingInput({
      ...validInput,
      whatsappCountryCode: "+1",
      whatsappNumber: "555",
    }),
    /8–15 digits/
  );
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
