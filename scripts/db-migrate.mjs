import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !databaseUrl.trim()) {
  console.error("REFUSED: Missing DATABASE_URL environment variable.");
  console.error("Set DATABASE_URL in your shell or .env.local, then re-run: npm run db:migrate");
  process.exit(1);
}

let dbHost = "unknown";
try {
  const parsed = new URL(databaseUrl);
  dbHost = parsed.host || parsed.hostname || "unknown";
} catch {
  console.error("REFUSED: DATABASE_URL is not a valid connection URL.");
  process.exit(1);
}

console.log(`Connecting to database host: ${dbHost}`);

const migrationsDir = path.resolve("db/migrations");
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const sql = neon(databaseUrl);

async function run() {
  for (const file of files) {
    const full = path.join(migrationsDir, file);
    const content = fs.readFileSync(full, "utf8");
    const statements = content
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.replace(/--.*$/gm, "").trim())
      .filter(Boolean);

    console.log(`Applying ${file} (${statements.length} statements) on ${dbHost}...`);
    for (const stmt of statements) {
      await sql.query(stmt);
    }
    console.log(`Applied ${file}`);
  }
  console.log("All migrations complete.");
}

run().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
