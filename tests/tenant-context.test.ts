import assert from "node:assert/strict";
import test from "node:test";
import { withTenant } from "@/lib/db";

test("tenant context rejects invalid organization and user identifiers before opening a transaction", async () => {
  await assert.rejects(
    withTenant(0, 1, () => undefined),
    /valid organization and authenticated user/
  );
  await assert.rejects(
    withTenant(1, Number.NaN, () => undefined),
    /valid organization and authenticated user/
  );
  await assert.rejects(
    withTenant("1; SELECT 1", 1, () => undefined),
    /valid organization and authenticated user/
  );
});
