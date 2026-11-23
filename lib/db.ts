// Database layer for PostgreSQL (pg), written to accept SQLite-style SQL
import { Pool, types, type PoolClient } from "pg";
import { AsyncLocalStorage } from "node:async_hooks";

// bigint (COUNT, SUM of ints) and numeric come back as numbers, not strings
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1700, (v) => parseFloat(v));

// Prepare connection URL with SSL if remote
function getConnectionString(): string | undefined {
  let url = process.env.DATABASE_URL;
  if (!url) return undefined;
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  if (!isLocal && !url.includes("sslmode=")) {
    url += (url.includes("?") ? "&" : "?") + "sslmode=require";
  }
  return url;
}

// Reuse one pool across dev hot reloads
const g = globalThis as unknown as { __pgPool?: Pool };
const pool =
  g.__pgPool ??
  new Pool({
    connectionString: getConnectionString(),
    max: process.env.VERCEL ? 3 : 10,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
  });

pool.on("error", (err) => {
  console.error("[pg pool background error]", err);
});

if (process.env.NODE_ENV !== "production") g.__pgPool = pool;

/** Translate common SQLite syntax to PostgreSQL */
function toPg(input: string): string {
  let sql = input.trim().replace(/;\s*$/, "");

  const orIgnore = /\bINSERT\s+OR\s+IGNORE\b/i.test(sql);

  sql = sql
    .replace(/\s+COLLATE\s+NOCASE/gi, "")
    .replace(/\bLIKE\b/gi, "ILIKE")
    .replace(/datetime\(\s*'now'\s*\)/gi, "NOW()")
    .replace(/date\(\s*'now'\s*\)/gi, "CURRENT_DATE")
    .replace(/\bifnull\(/gi, "COALESCE(")
    .replace(/\bgroup_concat\(/gi, "string_agg(")
    .replace(/\bINSERT\s+OR\s+IGNORE\b/gi, "INSERT")
    .replace(
      /strftime\(\s*'([^']+)'\s*,\s*([^)]+?)\s*\)/gi,
      (_m, fmt: string, arg: string) => {
        const pgFmt = fmt
          .replace(/%Y/g, "YYYY")
          .replace(/%m/g, "MM")
          .replace(/%d/g, "DD")
          .replace(/%H/g, "HH24")
          .replace(/%M/g, "MI")
          .replace(/%S/g, "SS");
        const a = /^'now'$/i.test(arg.trim())
          ? "NOW()"
          : `(${arg.trim()})::timestamp`;
        return `to_char(${a}, '${pgFmt}')`;
      }
    );

  if (orIgnore && !/ON\s+CONFLICT/i.test(sql)) {
    sql = /\bRETURNING\b/i.test(sql)
      ? sql.replace(/\bRETURNING\b/i, "ON CONFLICT DO NOTHING RETURNING")
      : `${sql} ON CONFLICT DO NOTHING`;
  }

  // ? placeholders -> $1, $2, ...
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

/** Accept get(sql, a, b) and get(sql, [a, b]) */
function normalize(args: any[]): any[] {
  return args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
}

// Queries inside transaction() run on the transaction's own connection
const txStorage = new AsyncLocalStorage<PoolClient>();

function query(sql: string, params: any[]) {
  const client = txStorage.getStore();
  return (client ?? pool).query(toPg(sql), params);
}

export async function transaction<T>(fn: () => Promise<T> | T): Promise<T> {
  if (txStorage.getStore()) return await fn(); // already inside a transaction

  const client = await pool.connect();
  try {
    return await txStorage.run(client, async () => {
      await client.query("BEGIN");
      try {
        const result = await fn();
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    });
  } finally {
    client.release();
  }
}

export async function withTenant<T>(
  organizationId: number | string,
  userId: number,
  fn: () => Promise<T> | T
): Promise<T> {
  const tenantId = String(organizationId);
  if (!/^[1-9]\d*$/.test(tenantId) || !Number.isSafeInteger(userId) || userId < 1) {
    throw new Error("A valid organization and authenticated user are required.");
  }
  if (txStorage.getStore()) {
    throw new Error("Tenant context must own the outermost transaction.");
  }

  return transaction(async () => {
    await query("SELECT set_config('app.tenant_id', ?, true)", [tenantId]);
    const membership = await query(
      `SELECT 1 FROM organization_memberships
       WHERE organization_id = ? AND user_id = ? AND status = 'active'`,
      [tenantId, userId]
    );
    if (membership.rowCount !== 1) {
      throw new Error("The authenticated user is not an active member of this organization.");
    }
    return await fn();
  });
}

type RunResult = { lastInsertRowid?: number; changes?: number };

async function runQuery(sql: string, params: any[]): Promise<RunResult> {
  const res = await query(sql, params);
  const out: RunResult = { changes: res.rowCount ?? 0 };
  const id = res.rows?.[0]?.id ?? res.rows?.[0]?.Id;
  if (id !== undefined && id !== null) out.lastInsertRowid = Number(id);
  return out;
}

/** Small better-sqlite3-style wrapper: db.prepare(sql).get/all/run(...) */
class PgWrapper {
  async exec(sql: string): Promise<void> {
    await query(sql, []);
  }

  prepare(sql: string) {
    return {
      get: async <T = any>(...args: any[]): Promise<T | undefined> =>
        (await query(sql, normalize(args))).rows[0] as T | undefined,
      all: async <T = any>(...args: any[]): Promise<T[]> =>
        (await query(sql, normalize(args))).rows as T[],
      run: (...args: any[]): Promise<RunResult> =>
        runQuery(sql, normalize(args)),
    };
  }
}

export const db = new PgWrapper();

/** Async helpers: get(sql, a, b) or get(sql, [a, b]) */
export async function get<T = any>(
  sql: string,
  ...params: any[]
): Promise<T | undefined> {
  return (await query(sql, normalize(params))).rows[0] as T | undefined;
}

export async function all<T = any>(sql: string, ...params: any[]): Promise<T[]> {
  return (await query(sql, normalize(params))).rows as T[];
}

export async function run(sql: string, ...params: any[]): Promise<RunResult> {
  return runQuery(sql, normalize(params));
}