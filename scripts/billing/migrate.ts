import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import postgres from "postgres";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const migrationDirectory = resolve(process.cwd(), "db/migrations");
    const names = (await readdir(migrationDirectory))
      .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
      .sort();
    if (names.length === 0) throw new Error("No billing migrations were found");
    await sql`CREATE TABLE IF NOT EXISTS billing_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    for (const name of names) {
      const [existing] = await sql`SELECT name FROM billing_migrations WHERE name=${name}`;
      if (existing) {
        console.log(`${name} already applied`);
        continue;
      }
      const body = await readFile(resolve(migrationDirectory, name), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`INSERT INTO billing_migrations (name) VALUES (${name})`;
      });
      console.log(`Applied ${name}`);
    }
  } finally { await sql.end(); }
}
void main();
