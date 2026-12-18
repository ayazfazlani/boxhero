import sanitizeHtml from "sanitize-html";

const richTextOptions: sanitizeHtml.IOptions = {
  allowedTags: ["a", "blockquote", "br", "div", "em", "i", "li", "ol", "p", "strong", "u", "ul"],
  allowedAttributes: { a: ["href", "title", "rel"] },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }, true),
  },
};

export function sanitizeRichTextHtml(value: string, maxTextLength = 10_000): string {
  let remaining = Math.max(0, maxTextLength);
  return sanitizeHtml(value, {
    ...richTextOptions,
    textFilter: (text) => {
      const clipped = text.slice(0, remaining);
      remaining -= clipped.length;
      return clipped;
    },
  });
}

export function richTextToPlainText(value: string): string {
  return sanitizeRichTextHtml(value)
    .replace(/<\/?(?:br|p|div|li|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
