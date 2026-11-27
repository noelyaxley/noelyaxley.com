import { XeroApiError, XeroContractError } from "./errors.js";
const TOKEN_URL = "https://identity.xero.com/connect/token";
export function createCustomConnectionTokenProvider(config, fetchImpl = fetch, now = Date.now) {
    if (!config.clientId || !config.clientSecret) {
        throw new XeroContractError("xero_auth_unconfigured", "Xero Custom Connection credentials are not configured.");
    }
    let cached;
    return {
        async getAccessToken() {
            if (cached && cached.expiresAt - 30_000 > now()) {
                return cached.accessToken;
            }
            const body = new URLSearchParams({ grant_type: "client_credentials" });
            if (config.scopes.length > 0) {
                body.set("scope", config.scopes.join(" "));
            }
            let response;
            try {
                response = await fetchImpl(TOKEN_URL, {
                    method: "POST",
                    headers: {
                        authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
                        "content-type": "application/x-www-form-urlencoded",
                        accept: "application/json",
                    },
                    body,
                });
            }
            catch (cause) {
                throw new XeroApiError({
                    code: "xero_token_network_failure",
                    message: "The Xero access token request did not complete.",
                    retryable: true,
                    cause,
                });
            }
            if (!response.ok) {
                throw new XeroApiError({
                    code: `xero_token_http_${response.status}`,
                    message: `The Xero access token request failed with status ${response.status}.`,
                    status: response.status,
                    retryable: response.status === 429 || response.status >= 500,
                    retryAfterMs: parseRetryAfterMs(response.headers.get("retry-after"), now()),
                    correlationId: response.headers.get("x-correlation-id") ?? undefined,
                });
            }
            const token = (await response.json());
            if (typeof token.access_token !== "string" ||
                typeof token.expires_in !== "number" ||
                token.expires_in <= 0) {
                throw new XeroApiError({
                    code: "xero_token_invalid_response",
                    message: "The Xero token endpoint returned an invalid response.",
                    retryable: false,
                });
            }
            cached = {
                accessToken: token.access_token,
                expiresAt: now() + token.expires_in * 1000,
            };
            return cached.accessToken;
        },
    };
}
export function parseRetryAfterMs(value, nowMs) {
    if (!value)
        return undefined;
    if (/^\d+$/.test(value.trim())) {
        return Number(value.trim()) * 1000;
    }
    const date = Date.parse(value);
    if (!Number.isFinite(date))
        return undefined;
    return Math.max(0, date - nowMs);
}
