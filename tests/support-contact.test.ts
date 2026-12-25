import assert from "node:assert/strict";
import test from "node:test";
import {
  supportWhatsAppDisplayPhone,
  supportWhatsAppUrl,
} from "@/lib/support-contact";

test("support WhatsApp link uses the support number and safely encodes its message", () => {
  const url = new URL(supportWhatsAppUrl("I need help with billing & invoices"));

  assert.equal(url.origin, "https://wa.me");
  assert.equal(url.pathname, "/923367057973");
  assert.equal(url.searchParams.get("text"), "I need help with billing & invoices");
  assert.equal(supportWhatsAppDisplayPhone, "+92 336 705 7973");
});
