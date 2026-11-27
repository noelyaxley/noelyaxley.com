import postgres, { type Sql } from "postgres";

let client: Sql | undefined;

export function getDb(databaseUrl = process.env.DATABASE_URL): Sql {
  if (!databaseUrl) throw new Error("DATABASE_URL is required for billing storage");
  if (!client) client = postgres(databaseUrl, { max: 8, idle_timeout: 20, connect_timeout: 10 });
  return client;
}

export async function closeDb(): Promise<void> {
  if (client) await client.end();
  client = undefined;
}
