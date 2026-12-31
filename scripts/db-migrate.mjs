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
  await sql.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const existingRows = await sql.query("SELECT filename FROM schema_migrations");
  const alreadyPresent = new Set(existingRows.map((r) => String(r.filename)));

  const applied = [];
  const skipped = [];

  for (const file of files) {
    if (alreadyPresent.has(file)) {
      console.log(`ALREADY PRESENT: ${file}`);
      skipped.push(file);
      continue;
    }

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
    await sql.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
    console.log(`APPLIED: ${file}`);
    applied.push(file);
  }

  console.log("--- Migration Summary ---");
  console.log(`Applied (${applied.length}): ${applied.length ? applied.join(", ") : "none"}`);
  console.log(`Already present (${skipped.length}): ${skipped.length ? skipped.join(", ") : "none"}`);
}

run().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
