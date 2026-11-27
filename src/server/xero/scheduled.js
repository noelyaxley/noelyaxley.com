import { randomUUID } from "node:crypto";
import { XeroAccountingAdapter } from "./adapter.js";
import {
    assertXeroOrganisation,
    createConfiguredXeroClient,
    readXeroProductionConfig,
} from "./config.js";
import { drainXeroAccountingJobs } from "./drain.js";

const emptySummary = Object.freeze({
    claimed: 0,
    succeeded: 0,
    retry: 0,
    reconciliationRequired: 0,
    deadLetter: 0,
});

/**
 * Drain production Xero work from a scheduled Vercel invocation.
 *
 * The kill switch is checked before configuration parsing, provider access,
 * database construction, or leasing. Enabling it does not weaken the existing
 * organisation and database identity preflights.
 */
export async function runScheduledXeroAccounting(input = {}) {
    const env = input.env ?? process.env;
    if (env.XERO_ALLOW_PRODUCTION_WRITES !== "true") {
        return { status: "disabled", ...emptySummary };
    }
    if (typeof input.createStore !== "function") {
        throw new Error("The scheduled Xero store factory is unavailable.");
    }

    const readConfig = input.readConfig ?? readXeroProductionConfig;
    const createClient = input.createClient ?? createConfiguredXeroClient;
    const assertOrganisation = input.assertOrganisation ?? assertXeroOrganisation;
    const createAdapter = input.createAdapter ?? ((client, config) => new XeroAccountingAdapter(client, {
        expectedClearingAccountId: config.expectedClearingAccountId,
    }));
    const drain = input.drain ?? drainXeroAccountingJobs;
    const createLeaseId = input.createLeaseId ?? randomUUID;

    // Provider identity is verified before the database factory can inspect or
    // lease a job. The store then independently verifies the production marker.
    const config = readConfig(env);
    const client = createClient(env);
    await assertOrganisation(client, config);
    const store = await input.createStore({
        databaseUrl: env.DATABASE_URL,
        environment: "production",
        expectedIdentity: {
            stripeAccountId: config.expectedStripeAccountId,
            xeroOrganisationId: config.expectedOrganisationId,
            xeroClearingAccountId: config.expectedClearingAccountId,
        },
    });

    try {
        const summary = await drain(store, createAdapter(client, config), {
            leaseOwner: `vercel-cron-${createLeaseId()}`,
            maxJobs: 20,
            leaseMs: 60_000,
            maxAttempts: 8,
        });
        return { status: "completed", ...summary };
    }
    finally {
        await store.close?.();
    }
}
