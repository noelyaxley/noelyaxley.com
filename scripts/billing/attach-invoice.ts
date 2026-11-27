import { getBillingConfig } from "../../src/lib/billing/config";
import { getDb, closeDb } from "../../src/lib/billing/db";
import { BillingStore } from "../../src/lib/billing/store";

async function main() {
  const [agreementId, obligationCode, xeroInvoiceId, xeroInvoiceNumber] = process.argv.slice(2);
  if (!agreementId || !obligationCode || !xeroInvoiceId || !xeroInvoiceNumber) throw new Error("Usage: npm run billing:attach-invoice -- agreement-id obligation-code xero-invoice-id invoice-number");
  const config = getBillingConfig();
  try {
  await new BillingStore(getDb(config.DATABASE_URL)).attachXeroInvoiceByCode({ agreementId, obligationCode, xeroInvoiceId, xeroInvoiceNumber });
  console.log(`Attached authorised Xero invoice ${xeroInvoiceNumber}`);
  } finally { await closeDb(); }
}
void main();
