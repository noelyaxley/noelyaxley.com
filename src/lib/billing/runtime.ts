import { getBillingConfig } from "./config";
import { getDb } from "./db";
import { BillingService } from "./service";
import { BillingStore } from "./store";
import { StripeSdkTransport } from "./stripe";

export function getBillingRuntime() {
  const config = getBillingConfig();
  const store = new BillingStore(getDb(config.DATABASE_URL));
  const stripe = new StripeSdkTransport(config.STRIPE_SECRET_KEY);
  const service = new BillingService(store, stripe, config.BILLING_BASE_URL);
  return { config, store, stripe, service };
}
