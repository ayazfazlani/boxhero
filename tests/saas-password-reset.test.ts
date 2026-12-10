import assert from "node:assert/strict";
import test from "node:test";
import {
  hashSaasPasswordResetToken,
  isSaasSessionVersionCurrent,
  parseSaasPasswordResetEmail,
  parseSaasPasswordResetSubmission,
} from "@/lib/saas-password-reset";

test("password reset email input is normalized and validated", () => {
  assert.equal(
    parseSaasPasswordResetEmail({ email: "  OWNER@Example.com " }),
    "owner@example.com"
  );
  assert.equal(parseSaasPasswordResetEmail({ email: "not-an-email" }), null);
  assert.equal(parseSaasPasswordResetEmail(null), null);
});

test("password reset submission requires a well-formed token and matching password", () => {
  const valid = {
    token: "A".repeat(43),
    password: "a-secure-password",
    passwordConfirmation: "a-secure-password",
  };
  assert.deepEqual(parseSaasPasswordResetSubmission(valid), {
    token: valid.token,
    password: valid.password,
  });
  assert.equal(
    parseSaasPasswordResetSubmission({ ...valid, passwordConfirmation: "different" }),
    null
  );
  assert.equal(parseSaasPasswordResetSubmission({ ...valid, token: "short" }), null);
  assert.equal(parseSaasPasswordResetSubmission({ ...valid, password: "short" }), null);
});

test("password reset tokens are stored as deterministic SHA-256 hashes", () => {
  const token = "A".repeat(43);
  const hash = hashSaasPasswordResetToken(token);
  assert.equal(hash, hashSaasPasswordResetToken(token));
  assert.equal(hash.length, 64);
  assert.notEqual(hash, token);
});

test("password changes invalidate existing SaaS sessions but preserve legacy sessions initially", () => {
  assert.equal(isSaasSessionVersionCurrent(undefined, 0), true);
  assert.equal(isSaasSessionVersionCurrent(0, 0), true);
  assert.equal(isSaasSessionVersionCurrent(0, 1), false);
  assert.equal(isSaasSessionVersionCurrent("1", 1), false);
});
