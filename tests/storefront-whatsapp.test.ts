import assert from "node:assert/strict";
import test from "node:test";
import { buildStorefrontWhatsAppOrderUrl } from "@/lib/storefront-whatsapp";

test("WhatsApp order link includes cart, selected branch, and customer details", () => {
  const url = buildStorefrontWhatsAppOrderUrl({
    phone: "+92 300 123 4567",
    storeName: "Example Store",
    items: [{
      name: "Everyday shirt",
      options: ["Size: M", "Color: Blue"],
      quantity: 2,
      unitPrice: 1500,
      currency: "PKR",
    }],
    subtotal: 3000,
    currency: "PKR",
    locationName: "Main branch",
    customerName: "Ayesha Khan",
    customerPhone: "0300 987 6543",
    deliveryInstructions: "House 12, Main Road",
  });

  assert.ok(url);
  const parsedUrl = new URL(url);
  assert.equal(parsedUrl.hostname, "wa.me");
  assert.equal(parsedUrl.pathname, "/923001234567");
  assert.match(parsedUrl.searchParams.get("text") ?? "", /2 × Everyday shirt \(Size: M, Color: Blue\)/);
  assert.match(parsedUrl.searchParams.get("text") ?? "", /Subtotal \(before delivery\/tax\): PKR 3,000/);
  assert.match(parsedUrl.searchParams.get("text") ?? "", /Selected location: Main branch/);
  assert.match(parsedUrl.searchParams.get("text") ?? "", /Delivery instructions: House 12, Main Road/);
});

test("WhatsApp order link is unavailable without an international-length phone or cart items", () => {
  const order = {
    phone: "12345",
    storeName: "Example Store",
    items: [{
      name: "Notebook",
      options: [],
      quantity: 1,
      unitPrice: 100,
      currency: "PKR",
    }],
    subtotal: 100,
    currency: "PKR",
  };

  assert.equal(buildStorefrontWhatsAppOrderUrl(order), null);
  assert.equal(buildStorefrontWhatsAppOrderUrl({ ...order, phone: "+92 300 123 4567", items: [] }), null);
});
