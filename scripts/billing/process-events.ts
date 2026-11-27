import { getBillingRuntime } from "../../src/lib/billing/runtime";
import { closeDb } from "../../src/lib/billing/db";
import { processNextStripeWebhook } from "../../src/lib/billing/webhooks";

async function main() {
  const runtime = getBillingRuntime();
  let processed = 0;
  try {
  while (processed < 100 && await processNextStripeWebhook(runtime)) processed += 1;
  console.log(JSON.stringify({ processed }));
  } finally { await closeDb(); }
}
void main();
