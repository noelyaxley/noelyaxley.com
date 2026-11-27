import { XeroApiError, safeFailure } from "./errors.js";
export async function drainXeroAccountingJobs(store, processor, options) {
    if (!options.leaseOwner.trim()) {
        throw new Error("A non-empty Xero accounting lease owner is required.");
    }
    const leaseMs = options.leaseMs ?? 60_000;
    const maxAttempts = options.maxAttempts ?? 8;
    const maxJobs = options.maxJobs ?? 25;
    const now = options.now ?? (() => new Date());
    const summary = {
        claimed: 0,
        succeeded: 0,
        retry: 0,
        reconciliationRequired: 0,
        deadLetter: 0,
    };
    while (summary.claimed < maxJobs) {
        const job = await store.claimNext({ leaseOwner: options.leaseOwner, leaseMs });
        if (!job)
            break;
        summary.claimed += 1;
        const identity = { jobId: job.id, leaseOwner: options.leaseOwner };
        let result;
        try {
            result = await processor.process(job);
        }
        catch (error) {
            const failure = safeFailure(error);
            const failureInput = {
                ...identity,
                errorCode: failure.errorCode,
                errorText: failure.errorText,
            };
            if (!failure.retryable) {
                await store.markReconciliationRequired(failureInput);
                summary.reconciliationRequired += 1;
            }
            else if (job.attempts >= maxAttempts) {
                await store.markDeadLetter(failureInput);
                summary.deadLetter += 1;
            }
            else {
                const delayMs = deterministicRetryDelayMs(job.attempts, failure.retryAfterMs);
                await store.markRetry({
                    ...failureInput,
                    nextAttemptAt: new Date(now().getTime() + delayMs),
                });
                summary.retry += 1;
            }
            continue;
        }
        // Store failures are deliberately outside the provider-error handler. If
        // either transition fails, let the lease expire. The next claim will
        // find/reuse the same provider object by reference and idempotency key.
        await store.recordPartialResult({ ...identity, result });
        await store.markSucceeded({ ...identity, result });
        summary.succeeded += 1;
    }
    return summary;
}
export function deterministicRetryDelayMs(attempt, retryAfterMs) {
    if (retryAfterMs !== undefined) {
        return Math.min(Math.max(retryAfterMs, 0), 24 * 60 * 60 * 1000);
    }
    const exponent = Math.max(0, Math.min(attempt - 1, 10));
    return Math.min(5_000 * 2 ** exponent, 60 * 60 * 1000);
}
export function retryableXeroFailure(input) {
    return new XeroApiError({
        code: input.code,
        message: input.message,
        retryable: true,
        retryAfterMs: input.retryAfterMs,
    });
}
