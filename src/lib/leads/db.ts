import postgres, { type Sql } from "postgres";

type LeadsClientCache = {
  databaseUrl: string;
  client: Sql;
};

const globalForLeads = globalThis as typeof globalThis & {
  __noelLeadsClient?: LeadsClientCache;
};

export function getLeadsDatabaseUrl(env: NodeJS.ProcessEnv = process.env) {
  return env.LEADS_DATABASE_URL || env.DATABASE_URL;
}

export function getLeadsDb(databaseUrl = getLeadsDatabaseUrl()): Sql {
  if (!databaseUrl) {
    throw new Error("Lead storage is not configured");
  }

  const cached = globalForLeads.__noelLeadsClient;
  if (cached?.databaseUrl === databaseUrl) return cached.client;

  const client = postgres(databaseUrl, {
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  globalForLeads.__noelLeadsClient = { databaseUrl, client };
  return client;
}

export async function closeLeadsDb() {
  const cached = globalForLeads.__noelLeadsClient;
  if (!cached) return;
  await cached.client.end();
  globalForLeads.__noelLeadsClient = undefined;
}
