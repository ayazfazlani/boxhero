import { get, all, run, transaction } from '@/lib/db';
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const sourcePath = process.argv[2] ? path.resolve(process.argv[2]) : "";
const targetPath = path.resolve(process.cwd(), process.env.STOCK_DB_PATH || "./data/stock.sqlite");

if (!sourcePath || !fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
  console.error("Usage: npm run import-db -- /path/to/laravel/database.sqlite");
  process.exit(1);
}
if (sourcePath === targetPath) {
  console.error("Source and destination are the same file. Import must create a separate copy.");
  process.exit(1);
}
if (fs.existsSync(targetPath)) {
  console.error(`Refusing to overwrite the existing destination: ${targetPath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
const source = new DatabaseSync(sourcePath, { readOnly: true });
try {
  const escapedPath = targetPath.replaceAll("'", "''");
  source.exec(`VACUUM INTO '${escapedPath}'`);
  console.log(`Database snapshot copied to ${targetPath}`);
  console.log("The Laravel source database was not modified.");
} finally {
  source.close();
}