import { readFile } from "node:fs/promises";
import { getBillingConfig } from "../../src/lib/billing/config";
import { getDb, closeDb } from "../../src/lib/billing/db";
import { BillingStore } from "../../src/lib/billing/store";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: npm run billing:mark-ready -- acceptance.json");
  const input = JSON.parse(await readFile(path, "utf8")) as { agreementId: string; deliverableVersion: string; criteria: string[]; evidenceReference: string; expiresAt: string };
  const config = getBillingConfig();
  try {
  const result = await new BillingStore(getDb(config.DATABASE_URL)).markReadyForAcceptance(input);
  console.log(JSON.stringify({ ...result, acceptanceUrl: `${config.BILLING_BASE_URL}/pay/${result.acceptanceUrlToken}` }, null, 2));
  } finally { await closeDb(); }
}
void main();
