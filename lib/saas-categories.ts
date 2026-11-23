export const businessCategories = [
  "general_retail",
  "clothing",
  "electronics",
  "mobile",
  "pharmacy",
  "hotel",
  "other",
] as const;

export type BusinessCategory = (typeof businessCategories)[number];
