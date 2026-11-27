import { parseRetryAfterMs } from "./auth.js";
import { XeroApiError, XeroContractError } from "./errors.js";
const ACCOUNTING_API_BASE = "https://api.xero.com/api.xro/2.0";
const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
export class XeroHttpClient {
    #tokenProvider;
    #fetch;
    #timeoutMs;
    #now;
    constructor(options) {
        this.#tokenProvider = options.tokenProvider;
        this.#fetch = options.fetchImpl ?? fetch;
        this.#timeoutMs = options.timeoutMs ?? 20_000;
        this.#now = options.now ?? Date.now;
    }
    get(path, query) {
        return this.#request("GET", path, query);
    }
    put(path, body, idempotencyKey) {
        if (!idempotencyKey || idempotencyKey.length > 128) {
            throw new XeroContractError("xero_invalid_idempotency_key", "The Xero idempotency key must contain 1 to 128 characters.");
        }
        return this.#request("PUT", path, undefined, body, idempotencyKey);
    }
    async #request(method, path, query, body, idempotencyKey) {
        if (!path.startsWith("/") || path.startsWith("//")) {
            throw new XeroContractError("xero_invalid_api_path", "The Xero API path is invalid.");
        }
        const token = await this.#tokenProvider.getAccessToken();
        const url = new URL(`${ACCOUNTING_API_BASE}${path}`);
        if (query)
            url.search = query.toString();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.#timeoutMs);
        let response;
        try {
            response = await this.#fetch(url, {
                method,
                headers: {
                    authorization: `Bearer ${token}`,
                    accept: "application/json",
                    ...(body === undefined ? {} : { "content-type": "application/json" }),
                    ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
                },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: controller.signal,
            });
        }
        catch (cause) {
            throw new XeroApiError({
                code: controller.signal.aborted
                    ? "xero_request_timeout"
                    : "xero_request_network_failure",
                message: controller.signal.aborted
                    ? "The Xero API request timed out."
                    : "The Xero API request did not complete.",
                retryable: true,
                cause,
            });
        }
        finally {
            clearTimeout(timeout);
        }
        if (!response.ok) {
            throw new XeroApiError({
                code: `xero_http_${response.status}`,
                message: `The Xero API request failed with status ${response.status}.`,
                status: response.status,
                retryable: RETRYABLE_STATUSES.has(response.status),
                retryAfterMs: parseRetryAfterMs(response.headers.get("retry-after"), this.#now()),
                correlationId: response.headers.get("x-correlation-id") ?? undefined,
            });
        }
        if (response.status === 204)
            return {};
        try {
            return await response.json();
        }
        catch (cause) {
            throw new XeroApiError({
                code: "xero_invalid_json_response",
                message: "The Xero API returned an invalid JSON response.",
                retryable: false,
                cause,
            });
        }
    }
}
