import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { verifyStripeWebhookSignature } from "@/lib/saas-stripe";

const webhookSecret = "whsec_test_secret";

function signatureFor(payload: string, timestamp: number) {
  const signature = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

test("Stripe webhook signature accepts a signed current payload", () => {
  const payload = JSON.stringify({ id: "evt_test_1", type: "invoice.paid" });
  const timestamp = 1_800_000_000;
  assert.equal(
    verifyStripeWebhookSignature(payload, signatureFor(payload, timestamp), webhookSecret, timestamp),
    true
  );
});

test("Stripe webhook signature rejects modified payloads and bad signatures", () => {
  const payload = JSON.stringify({ id: "evt_test_2", type: "invoice.paid" });
  const timestamp = 1_800_000_000;
  assert.equal(
    verifyStripeWebhookSignature(`${payload} `, signatureFor(payload, timestamp), webhookSecret, timestamp),
    false
  );
  assert.equal(
    verifyStripeWebhookSignature(payload, `t=${timestamp},v1=${"a".repeat(64)}`, webhookSecret, timestamp),
    false
  );
});

test("Stripe webhook signature rejects stale and malformed timestamps", () => {
  const payload = JSON.stringify({ id: "evt_test_3", type: "invoice.paid" });
  const timestamp = 1_800_000_000;
  const validSignature = signatureFor(payload, timestamp);
  assert.equal(
    verifyStripeWebhookSignature(payload, validSignature, webhookSecret, timestamp + 301),
    false
  );
  assert.equal(
    verifyStripeWebhookSignature(payload, `t=invalid,v1=${"a".repeat(64)}`, webhookSecret, timestamp),
    false
  );
});
