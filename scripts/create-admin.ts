// scripts/create-admin.ts
import { get, all, run, transaction } from '@/lib/db';
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

// Load .env.local manually (no external dotenv package)
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, { encoding: "utf8" });
  envContent.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const [key, ...rest] = trimmed.split("=");
    const value = rest.join("=").replace(/^"|"$/g, "");
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  });
}

const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");

async function main() {
  const [nameArg, emailArg] = process.argv.slice(2);
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const name = nameArg?.trim() || (await prompt.question("Admin name: ")).trim();
    const email = (emailArg?.trim() || (await prompt.question("Admin email: ")).trim()).toLowerCase();
    const password = await prompt.question(
      "Admin password (minimum 12 characters): ",
      { signal: AbortSignal.timeout(300_000) }
    );

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      throw new Error("Provide a name, valid email, and password with at least 12 characters.");
    }

    if (await get("SELECT 1 FROM users WHERE lower(email) = ?", email)) {
      throw new Error("That email already has an account.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const role = (await get(
      "SELECT id FROM roles WHERE name = 'super admin' AND guard_name = 'web'"
    )) as { id: number } | undefined;
    if (!role) throw new Error("The super admin role was not initialized.");

    const created = await run(
      `INSERT INTO users(name, email, password, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
      name,
      email,
      passwordHash,
      now(),
      now()
    );
    const userId = created?.lastInsertRowid;
    if (userId == null) throw new Error("Could not read the new user's id.");

    await run(
      "INSERT INTO model_has_roles(role_id, model_type, model_id) VALUES (?, 'App\\Models\\User', ?)",
      role.id,
      Number(userId)
    );

    console.log(`Administrator account created for ${email}.`);
  } finally {
    prompt.close();
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Could not create the administrator.");
    process.exitCode = 1;
  })
  .finally(() => {
    process.exit(process.exitCode ?? 0);
  });
