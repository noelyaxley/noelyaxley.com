export class XeroContractError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = "XeroContractError";
        this.code = code;
    }
}
export class XeroApiError extends Error {
    code;
    status;
    retryable;
    retryAfterMs;
    correlationId;
    constructor(input) {
        super(input.message, input.cause === undefined ? undefined : { cause: input.cause });
        this.name = "XeroApiError";
        this.code = input.code;
        this.status = input.status;
        this.retryable = input.retryable;
        this.retryAfterMs = input.retryAfterMs;
        this.correlationId = input.correlationId;
    }
}
export function safeFailure(error) {
    if (error instanceof XeroApiError) {
        const correlation = error.correlationId
            ? ` Correlation: ${error.correlationId}.`
            : "";
        return {
            errorCode: error.code,
            errorText: `${error.message}${correlation}`.slice(0, 500),
            retryable: error.retryable,
            retryAfterMs: error.retryAfterMs,
        };
    }
    if (error instanceof XeroContractError) {
        return {
            errorCode: error.code,
            errorText: error.message.slice(0, 500),
            retryable: false,
        };
    }
    return {
        errorCode: "xero_unclassified_failure",
        errorText: "The Xero accounting job failed with an unclassified local error.",
        retryable: false,
    };
}
