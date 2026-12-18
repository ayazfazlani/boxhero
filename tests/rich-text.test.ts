import assert from "node:assert/strict";
import test from "node:test";
import { richTextToPlainText, sanitizeRichTextHtml } from "../lib/rich-text";

test("rich text sanitizer preserves supported formatting and strips unsafe elements", () => {
  const result = sanitizeRichTextHtml(
    '<p><strong>Good</strong><script>alert(1)</script><a href="javascript:alert(1)" onclick="alert(1)">link</a></p>',
  );

  assert.match(result, /<strong>Good<\/strong>/);
  assert.doesNotMatch(result, /script|onclick|javascript:/i);
  assert.match(result, /<a rel="noopener noreferrer">link<\/a>/);
});

test("plain text descriptions omit formatting tags", () => {
  assert.equal(richTextToPlainText("<p>First</p><p><strong>Second</strong></p>"), "First Second");
});

test("rich text character limit counts text without counting formatting", () => {
  assert.equal(sanitizeRichTextHtml("<p><strong>12345</strong></p>", 3), "<p><strong>123</strong></p>");
});
