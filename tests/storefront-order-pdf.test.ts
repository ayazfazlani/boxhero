import assert from "node:assert/strict";
import test from "node:test";
import { buildStorefrontOrderPdf } from "@/lib/storefront-order-pdf";

test("order-list PDF escapes text and includes a valid cross-reference table", () => {
  const pdf = buildStorefrontOrderPdf(["Order (A) \\\\ item", "Cafe\u0301"]);
  assert.match(pdf, /^%PDF-1\.4/);
  assert.ok(pdf.includes("(Order \\(A\\) "));
  assert.match(pdf, /\(Cafe\) Tj/);
  assert.match(pdf, /xref\n0 \d+\n/);
  assert.match(pdf, /%%EOF\n$/);
});
