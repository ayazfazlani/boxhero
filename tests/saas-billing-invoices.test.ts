import assert from "node:assert/strict";
import test from "node:test";
import { parseStripeInvoice } from "@/lib/saas-billing-invoices";

const invoice = {
  id: "in_test123",
  customer: { id: "cus_test123" },
  parent: { subscription_details: { subscription: "sub_test123" } },
  number: "INV-0001",
  status: "paid",
  currency: "USD",
  amount_due: 1200,
  amount_paid: 1200,
  amount_remaining: 0,
  attempt_count: 1,
  created: 1_800_000_000,
  status_transitions: { finalized_at: 1_800_000_001, paid_at: 1_800_000_002 },
  due_date: null,
  period_start: 1_800_000_000,
  period_end: 1_802_592_000,
  billing_reason: "subscription_cycle",
};

test("Stripe invoice snapshots normalize IDs, currency, amounts, and dates", () => {
  const parsed = parseStripeInvoice(invoice);
  assert.equal(parsed.id, "in_test123");
  assert.equal(parsed.customerId, "cus_test123");
  assert.equal(parsed.subscriptionId, "sub_test123");
  assert.equal(parsed.currency, "usd");
  assert.equal(parsed.amountPaid, 1200);
  assert.equal(parsed.paidAt?.toISOString(), "2027-01-15T08:00:02.000Z");
});

test("Stripe invoice snapshots reject invalid financial fields", () => {
  assert.throws(
    () => parseStripeInvoice({ ...invoice, amount_paid: 12.5 }),
    /amount paid is invalid/
  );
  assert.throws(
    () => parseStripeInvoice({ ...invoice, currency: "US" }),
    /currency is invalid/
  );
});
