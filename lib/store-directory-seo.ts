import type { Metadata } from "next";
import { getSiteUrl } from "@/lib/site-url";

type StoreDirectorySearchParams = {
  category?: string | string[];
  city?: string | string[];
  q?: string | string[];
};

function hasValue(value: string | string[] | undefined): boolean {
  const values = Array.isArray(value) ? value : [value];
  return values.some((item) => Boolean(item?.trim()));
}

export function getStoreDirectoryRobots(
  searchParams: StoreDirectorySearchParams
): Pick<Metadata, "alternates" | "robots"> {
  const categories = Array.isArray(searchParams.category)
    ? searchParams.category
    : [searchParams.category];
  const hasCategoryFilter = categories.some(
    (category) => Boolean(category?.trim()) && category !== "all"
  );
  const hasFilters =
    hasCategoryFilter || hasValue(searchParams.city) || hasValue(searchParams.q);

  return {
    alternates: { canonical: `${getSiteUrl()}/stores` },
    robots: { index: !hasFilters, follow: true },
  };
}
