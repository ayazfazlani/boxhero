import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeOptionalWhatsAppPhone,
  splitWhatsAppPhone,
  whatsappCountryCodes,
} from "@/lib/whatsapp-phone";

test("store WhatsApp numbers use a selected calling code and preserve optionality", () => {
  assert.deepEqual(normalizeOptionalWhatsAppPhone("", ""), { ok: true, phone: null });
  assert.deepEqual(normalizeOptionalWhatsAppPhone("+92", "300 123-4567"), {
    ok: true,
    phone: "+923001234567",
  });
  assert.deepEqual(splitWhatsAppPhone("+923001234567"), {
    whatsappCountryCode: "+92",
    whatsappNumber: "3001234567",
  });
  assert.equal(whatsappCountryCodes.some(([, code]) => code === "+92"), true);
});

test("store WhatsApp numbers reject missing codes and invalid lengths", () => {
  assert.deepEqual(normalizeOptionalWhatsAppPhone("", "3001234567"), {
    ok: false,
    error: "Choose a WhatsApp country calling code.",
  });
  assert.deepEqual(normalizeOptionalWhatsAppPhone("+1", "555"), {
    ok: false,
    error: "WhatsApp number must contain 8–15 digits including the country calling code.",
  });
});
