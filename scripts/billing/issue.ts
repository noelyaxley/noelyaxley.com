import { readFile } from "node:fs/promises";
import { getBillingConfig } from "../../src/lib/billing/config";
import { getDb, closeDb } from "../../src/lib/billing/db";
import { BillingService } from "../../src/lib/billing/service";
import { BillingStore } from "../../src/lib/billing/store";
import { StripeSdkTransport } from "../../src/lib/billing/stripe";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: npm run billing:issue -- agreement.json");
  const config = getBillingConfig();
  try {
  const service = new BillingService(new BillingStore(getDb(config.DATABASE_URL)), new StripeSdkTransport(config.STRIPE_SECRET_KEY), config.BILLING_BASE_URL);
  const result = await service.issueAgreement(JSON.parse(await readFile(path, "utf8")));
  console.log(JSON.stringify(result, null, 2));
  } finally { await closeDb(); }
}
void main();
