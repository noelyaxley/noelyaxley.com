#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { XeroAccountingAdapter } from "../../src/server/xero/adapter.js";
import { assertXeroOrganisation, createConfiguredXeroClient, readXeroRunnerConfig, } from "../../src/server/xero/config.js";
import { drainXeroAccountingJobs } from "../../src/server/xero/drain.js";
async function main() {
    const modulePath = process.env.XERO_ACCOUNTING_STORE_MODULE;
    const databaseUrl = process.env.DATABASE_URL;
    if (!modulePath) {
        throw new Error("XERO_ACCOUNTING_STORE_MODULE is required.");
    }
    if (!databaseUrl) {
        throw new Error("DATABASE_URL is required.");
    }
    // Validate the selected mode and exact connected organisation before a database job can be leased.
    const config = readXeroRunnerConfig();
    const client = createConfiguredXeroClient();
    await assertXeroOrganisation(client, config);
    const imported = (await import(pathToFileURL(resolve(modulePath)).href));
    if (typeof imported.createXeroAccountingJobStore !== "function") {
        throw new Error("The store module must export createXeroAccountingJobStore({ databaseUrl, environment }).");
    }
    const store = await imported.createXeroAccountingJobStore({
        databaseUrl,
        environment: config.environment,
        expectedIdentity: config.environment === "production" ? {
            stripeAccountId: config.expectedStripeAccountId,
            xeroOrganisationId: config.expectedOrganisationId,
            xeroClearingAccountId: config.expectedClearingAccountId,
        } : undefined,
    });
    const maxJobs = readPositiveInteger(process.env.XERO_MAX_JOBS, 25);
    const leaseMs = readPositiveInteger(process.env.XERO_LEASE_MS, 60_000);
    const maxAttempts = readPositiveInteger(process.env.XERO_MAX_ATTEMPTS, 8);
    try {
        const summary = await drainXeroAccountingJobs(store, new XeroAccountingAdapter(client, {
            expectedClearingAccountId: config.expectedClearingAccountId,
        }), {
            leaseOwner: process.env.XERO_LEASE_OWNER ?? `xero-${randomUUID()}`,
            maxJobs,
            leaseMs,
            maxAttempts,
        });
        process.stdout.write(`${JSON.stringify(summary)}\n`);
    }
    finally {
        await store.close?.();
    }
}
function readPositiveInteger(value, fallback) {
    if (value === undefined)
        return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error("Xero runner numeric settings must be positive integers.");
    }
    return parsed;
}
main().catch((error) => {
    const message = error instanceof Error ? error.message : "Unknown runner failure";
    process.stderr.write(`Xero accounting runner failed: ${message}\n`);
    process.exitCode = 1;
});
