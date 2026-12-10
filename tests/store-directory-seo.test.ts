import assert from "node:assert/strict";
import test from "node:test";
import { getStoreDirectoryRobots } from "@/lib/store-directory-seo";
import { getSiteUrl } from "@/lib/site-url";

const directoryCanonical = `${getSiteUrl()}/stores`;

test("the unfiltered directory and all-categories view remain indexable", () => {
  assert.deepEqual(getStoreDirectoryRobots({}), {
    alternates: { canonical: directoryCanonical },
    robots: { index: true, follow: true },
  });
  assert.deepEqual(getStoreDirectoryRobots({ category: "all" }).robots, {
    index: true,
    follow: true,
  });
});

test("filtered store directory URLs are noindex and canonicalize to the directory", () => {
  for (const searchParams of [
    { category: "clothing" },
    { city: "Lahore" },
    { q: "boutique" },
    { category: ["all", "mobile"] },
  ]) {
    assert.deepEqual(getStoreDirectoryRobots(searchParams), {
      alternates: { canonical: directoryCanonical },
      robots: { index: false, follow: true },
    });
  }
});
