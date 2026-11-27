import assert from "node:assert/strict";
import test from "node:test";
import { XeroAccountingAdapter } from "../../src/server/xero/adapter.js";
import { deterministicRetryDelayMs, drainXeroAccountingJobs, retryableXeroFailure, } from "../../src/server/xero/drain.js";
import { XeroContractError } from "../../src/server/xero/errors.js";
const job = {
    id: "job-1",
    action: "APPLY_PAYMENT",
    dedupeKey: "APPLY_PAYMENT:in_123",
    attempts: 1,
    payload: {
        version: 1,
        action: "APPLY_PAYMENT",
        agreementId: "agreement-1",
        currency: "AUD",
        amountMinor: 132_000,
        sourceProvider: "stripe",
        sourceObjectId: "in_123",
        xeroInvoiceId: "22222222-2222-4222-8222-222222222222",
        xeroContactId: "11111111-1111-4111-8111-111111111111",
        paidDate: "2026-11-27",
        clearingAccountId: "44444444-4444-4444-8444-444444444444",
    },
};
const result = {
    action: "APPLY_PAYMENT",
    xeroInvoiceId: "22222222-2222-4222-8222-222222222222",
    xeroPaymentId: "33333333-3333-4333-8333-333333333333",
    xeroReference: "NX-P-abc",
    providerState: "AUTHORISED",
    reused: false,
};
class MemoryStore {
    queue = [];
    calls = [];
    retryAt;
    async claimNext() {
        this.calls.push("claim");
        return this.queue.shift() ?? null;
    }
    async recordPartialResult() {
        this.calls.push("partial");
    }
    async markSucceeded() {
        this.calls.push("succeeded");
    }
    async markRetry(input) {
        this.calls.push("retry");
        this.retryAt = input.nextAttemptAt;
    }
    async markDeadLetter() {
        this.calls.push("dead-letter");
    }
    async markReconciliationRequired() {
        this.calls.push("reconciliation");
    }
}
test("persists the provider result before marking the outbox job succeeded", async () => {
    const store = new MemoryStore();
    store.queue.push(job);
    const summary = await drainXeroAccountingJobs(store, { process: async () => result }, { leaseOwner: "test-runner", maxJobs: 1 });
    assert.deepEqual(summary, {
        claimed: 1,
        succeeded: 1,
        retry: 0,
        reconciliationRequired: 0,
        deadLetter: 0,
    });
    assert.deepEqual(store.calls, ["claim", "partial", "succeeded"]);
});
test("leaves the lease to expire when partial-result persistence fails", async () => {
    const store = new MemoryStore();
    store.queue.push(job);
    store.recordPartialResult = async () => {
        store.calls.push("partial");
        throw new Error("database unavailable");
    };
    await assert.rejects(drainXeroAccountingJobs(store, { process: async () => result }, { leaseOwner: "test-runner", maxJobs: 1 }), /database unavailable/);
    assert.deepEqual(store.calls, ["claim", "partial"]);
});
test("honours Xero Retry-After rather than immediately replaying a write", async () => {
    const store = new MemoryStore();
    store.queue.push(job);
    await drainXeroAccountingJobs(store, {
        process: async () => {
            throw retryableXeroFailure({
                code: "xero_http_429",
                message: "Rate limited.",
                retryAfterMs: 41_000,
            });
        },
    }, {
        leaseOwner: "test-runner",
        maxJobs: 1,
        now: () => new Date("2026-11-27T00:00:00Z"),
    });
    assert.deepEqual(store.calls, ["claim", "retry"]);
    assert.equal(store.retryAt?.toISOString(), "2026-11-27T00:00:41.000Z");
});
test("moves deterministic accounting mismatches to reconciliation", async () => {
    const store = new MemoryStore();
    store.queue.push(job);
    await drainXeroAccountingJobs(store, {
        process: async () => {
            throw new XeroContractError("xero_payment_amount_mismatch", "Gross amount mismatch.");
        },
    }, { leaseOwner: "test-runner", maxJobs: 1 });
    assert.deepEqual(store.calls, ["claim", "reconciliation"]);
});
test("moves a stale Xero invoice to reconciliation without writing a payment", async () => {
    const store = new MemoryStore();
    store.queue.push(job);
    let paymentWrites = 0;
    const adapter = new XeroAccountingAdapter({
        get: async (path) => path === "/Payments"
            ? { Payments: [] }
            : {
                Invoices: [
                    {
                        InvoiceID: job.payload.xeroInvoiceId,
                        Type: "ACCREC",
                        Status: "PAID",
                        AmountDue: 0,
                        CurrencyCode: "AUD",
                        Contact: { ContactID: job.payload.xeroContactId },
                    },
                ],
            },
        put: async () => {
            paymentWrites += 1;
            return {};
        },
    });
    const summary = await drainXeroAccountingJobs(store, adapter, { leaseOwner: "test-runner", maxJobs: 1 });
    assert.deepEqual(summary, {
        claimed: 1,
        succeeded: 0,
        retry: 0,
        reconciliationRequired: 1,
        deadLetter: 0,
    });
    assert.deepEqual(store.calls, ["claim", "reconciliation"]);
    assert.equal(paymentWrites, 0);
});
test("dead-letters exhausted transient failures without another retry", async () => {
    const store = new MemoryStore();
    store.queue.push({ ...job, attempts: 8 });
    await drainXeroAccountingJobs(store, {
        process: async () => {
            throw retryableXeroFailure({
                code: "xero_request_timeout",
                message: "Timed out.",
            });
        },
    }, { leaseOwner: "test-runner", maxJobs: 1, maxAttempts: 8 });
    assert.deepEqual(store.calls, ["claim", "dead-letter"]);
});
test("uses deterministic capped exponential backoff", () => {
    assert.equal(deterministicRetryDelayMs(1), 5_000);
    assert.equal(deterministicRetryDelayMs(2), 10_000);
    assert.equal(deterministicRetryDelayMs(20), 3_600_000);
});
