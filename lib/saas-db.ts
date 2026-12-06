import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { saasDatabaseErrorCodes } from "@/lib/saas-errors";

const clientStorage = new AsyncLocalStorage<PoolClient>();
const clientQueues = new WeakMap<PoolClient, Promise<unknown>>();
const tenantLockKey = "saas_pg_pool";
type PoolGlobal = typeof globalThis & { [tenantLockKey]?: Pool };

function getPool(): Pool {
  const connectionString = process.env.SAAS_DATABASE_URL;
  if (!connectionString) {
    throw new Error("SAAS_DATABASE_URL is required for SaaS platform requests.");
  }
  const globalPool = globalThis as PoolGlobal;
  if (!globalPool[tenantLockKey]) {
    const pool = new Pool({
      connectionString,
      max: process.env.VERCEL ? 3 : 10,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    });
    pool.on("error", (error) => {
      console.error(
        `[saas pg pool background error] name=${error.name} codes=${saasDatabaseErrorCodes(error).join(",") || "none"}`
      );
    });
    globalPool[tenantLockKey] = pool;
  }
  return globalPool[tenantLockKey];
}

/**
 * pg clients cannot run concurrent queries. Tenant/admin helpers bind one
 * client via AsyncLocalStorage, so Promise.all(saasQuery...) must be serialized.
 */
function queryOnClient<Row extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  values: unknown[]
): Promise<QueryResult<Row>> {
  const previous = clientQueues.get(client) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => client.query<Row>(sql, values));
  clientQueues.set(
    client,
    next.then(
      () => undefined,
      () => undefined
    )
  );
  return next;
}

export async function saasQuery<Row extends QueryResultRow = QueryResultRow>(
  sql: string,
  values: unknown[] = []
): Promise<QueryResult<Row>> {
  const client = clientStorage.getStore();
  return client
    ? queryOnClient<Row>(client, sql, values)
    : getPool().query<Row>(sql, values);
}

export async function saasTransaction<T>(
  fn: () => Promise<T> | T
): Promise<T> {
  if (clientStorage.getStore()) return await fn();
  let client: PoolClient;
  try {
    client = await getPool().connect();
  } catch (error) {
    console.error(
      `[saas pg transaction connection failed] name=${error instanceof Error ? error.name : typeof error} codes=${saasDatabaseErrorCodes(error).join(",") || "none"}`
    );
    throw error;
  }
  try {
    return await clientStorage.run(client, async () => {
      await client.query("BEGIN");
      try {
        const result = await fn();
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    });
  } finally {
    client.release();
  }
}

export async function withSaasTenant<T>(
  organizationId: number,
  userId: number,
  fn: () => Promise<T> | T
): Promise<T> {
  if (!Number.isSafeInteger(organizationId) || organizationId < 1 ||
      !Number.isSafeInteger(userId) || userId < 1) {
    throw new Error("A valid organization and authenticated user are required.");
  }
  if (clientStorage.getStore()) {
    throw new Error("Tenant context must own the outermost SaaS transaction.");
  }

  return saasTransaction(async () => {
    await saasQuery("SELECT set_config('app.user_id', $1, true)", [
      String(userId),
    ]);
    await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [
      String(organizationId),
    ]);
    const membership = await saasQuery(
      `SELECT 1 FROM organization_memberships
       WHERE organization_id = $1 AND user_id = $2 AND status = 'active'`,
      [organizationId, userId]
    );
    if (membership.rowCount !== 1) {
      throw new Error("The authenticated user is not an active member of this organization.");
    }
    return await fn();
  });
}

export async function withSaasUser<T>(
  userId: number,
  fn: () => Promise<T> | T
): Promise<T> {
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw new Error("A valid authenticated user is required.");
  }
  return saasTransaction(async () => {
    await saasQuery("SELECT set_config('app.user_id', $1, true)", [
      String(userId),
    ]);
    return await fn();
  });
}
