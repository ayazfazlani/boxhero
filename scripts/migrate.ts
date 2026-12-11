import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import nextEnv from "@next/env";
import {
  isSaasDatabaseConnectionError,
  saasDatabaseErrorCodes,
} from "@/lib/saas-errors";

nextEnv.loadEnvConfig(process.cwd());
const migrationDirectory = path.resolve(process.cwd(), "database/migrations");
const migrationNamePattern = /^\d{4}_[a-z0-9_-]+\.sql$/;
const lockId = 781_443_291;
const connectionAttempts = 5;
const connectionTimeoutMillis = 10_000;

function dedicatedDatabaseUrl(): string {
  const value = process.env.SAAS_MIGRATIONS_DATABASE_URL;
  if (!value) {
    throw new Error(
      "SAAS_MIGRATIONS_DATABASE_URL is missing. Add the schema-owner PostgreSQL URL to .env.local; the migration will not use SAAS_DATABASE_URL or DATABASE_URL."
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("SAAS_MIGRATIONS_DATABASE_URL must be a valid PostgreSQL connection URL.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("SAAS_MIGRATIONS_DATABASE_URL must use the postgres or postgresql protocol.");
  }
  return value;
}

async function connectWithRetry(pool: Pool): Promise<PoolClient> {
  for (let attempt = 1; attempt <= connectionAttempts; attempt += 1) {
    try {
      return await pool.connect();
    } catch (error) {
      const codes = saasDatabaseErrorCodes(error).join(",") || "unknown";
      if (!isSaasDatabaseConnectionError(error) || attempt === connectionAttempts) {
        console.error(
          `Database connection failed on attempt ${attempt}/${connectionAttempts} (${codes}).`
        );
        throw error;
      }

      const delayMillis = Math.min(1_000 * 2 ** (attempt - 1), 8_000);
      console.warn(
        `Database connection attempt ${attempt}/${connectionAttempts} failed (${codes}); retrying in ${delayMillis / 1_000}s.`
      );
      await new Promise<void>((resolve) => setTimeout(resolve, delayMillis));
    }
  }

  throw new Error("Database connection retry limit reached.");
}

async function main() {
  const pool = new Pool({
    connectionString: dedicatedDatabaseUrl(),
    max: 1,
    connectionTimeoutMillis,
  });
  let client: PoolClient;
  try {
    console.info("Connecting to the configured migration database...");
    client = await connectWithRetry(pool);
    console.info("Connected to the configured migration database.");
  } catch (error) {
    await pool.end();
    throw error;
  }

  try {
    await client.query("SELECT pg_advisory_lock($1)", [lockId]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    let appliedCount = 0;
    let alreadyAppliedCount = 0;
    const files = (await readdir(migrationDirectory))
      .filter((name) => migrationNamePattern.test(name))
      .sort();
    if (files.length === 0) {
      throw new Error(`No SQL migrations found in ${migrationDirectory}.`);
    }

    for (const name of files) {
      const sql = await readFile(path.join(migrationDirectory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const applied = await client.query<{ checksum: string }>(
        "SELECT checksum FROM schema_migrations WHERE name = $1",
        [name]
      );
      if (applied.rowCount) {
        if (applied.rows[0].checksum !== checksum) {
          throw new Error(
            `Applied migration ${name} has changed. Add a new migration instead of editing it.`
          );
        }
        alreadyAppliedCount += 1;
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations(name, checksum) VALUES ($1, $2)",
          [name, checksum]
        );
        await client.query("COMMIT");
        console.info(`Applied ${name}`);
        appliedCount += 1;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
    console.info(
      `Migration complete: ${appliedCount} applied, ${alreadyAppliedCount} already applied.`
    );
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [lockId]);
    } finally {
      client.release();
    }
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Database migration failed."
  );
  process.exitCode = 1;
});
