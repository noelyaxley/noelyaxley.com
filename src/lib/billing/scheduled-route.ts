import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isBillingRuntimeConfigured } from "./config";
import { getBillingRuntime } from "./runtime";
import { createXeroAccountingJobStore } from "./store";
import { processNextStripeWebhook } from "./webhooks";
import { runScheduledXeroAccounting } from "@/server/xero/scheduled.js";

type Runtime = ReturnType<typeof getBillingRuntime>;
type AccountingSummary = Awaited<ReturnType<typeof runScheduledXeroAccounting>>;

export interface ScheduledBillingDependencies {
  isRuntimeConfigured(): boolean;
  getRuntime(): Runtime;
  processWebhook(runtime: Runtime): Promise<boolean>;
  runAccounting(): Promise<AccountingSummary>;
}

const dependencies: ScheduledBillingDependencies = {
  isRuntimeConfigured: isBillingRuntimeConfigured,
  getRuntime: getBillingRuntime,
  processWebhook: processNextStripeWebhook,
  runAccounting: () => runScheduledXeroAccounting({ createStore: createXeroAccountingJobStore }),
};

const disabledAccounting = Object.freeze({
  status: "disabled" as const,
  claimed: 0,
  succeeded: 0,
  retry: 0,
  reconciliationRequired: 0,
  deadLetter: 0,
});

function isAuthorized(request: Request): boolean {
  // Vercel Cron sends CRON_SECRET on GET. Preserve BILLING_CRON_SECRET for the
  // existing operator-triggered POST without broadening either credential.
  const secret = request.method === "GET"
    ? process.env.CRON_SECRET
    : process.env.BILLING_CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function handleScheduledBillingRequest(
  request: Request,
  runtimeDependencies: ScheduledBillingDependencies = dependencies,
) {
  // Authentication deliberately precedes configuration checks, runtime
  // construction, database access, provider preflight, or any queue lease.
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Production can register the schedule before its Stripe credentials and
  // webhook secret are complete. In that state, GET is an inert 200 rather
  // than a noisy failure every ten minutes. The manual POST remains strict.
  if (request.method === "GET" && !runtimeDependencies.isRuntimeConfigured()) {
    return NextResponse.json({
      status: "disabled",
      stripeEvents: { processed: 0, status: "disabled" },
      xeroAccounting: disabledAccounting,
    });
  }

  const runtime = runtimeDependencies.getRuntime();
  let processed = 0;
  let stripeEventsFailed = false;
  try {
    while (processed < 20 && await runtimeDependencies.processWebhook(runtime)) processed += 1;
  } catch {
    stripeEventsFailed = true;
    console.error("Scheduled Stripe webhook drain failed.");
  }

  let accounting: AccountingSummary | { status: "failed" };
  try {
    accounting = await runtimeDependencies.runAccounting();
  } catch {
    accounting = { status: "failed" };
    console.error("Scheduled Xero accounting drain failed.");
  }

  const failed = stripeEventsFailed || accounting.status === "failed";
  return NextResponse.json({
    status: failed ? "failed" : "completed",
    stripeEvents: { processed, status: stripeEventsFailed ? "failed" : "completed" },
    xeroAccounting: accounting,
  }, { status: failed ? 500 : 200 });
}
