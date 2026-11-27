import { createCustomConnectionTokenProvider } from "./auth.js";
import { XeroHttpClient } from "./client.js";
import { XeroContractError } from "./errors.js";
const SCOPES = [
    "accounting.invoices",
    "accounting.payments",
    "accounting.settings.read",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STRIPE_ACCOUNT_ID = /^acct_[A-Za-z0-9]+$/;
export function readXeroDemoConfig(env = process.env) {
    if (env.XERO_ENVIRONMENT !== "demo") {
        throw new XeroContractError("xero_environment_not_demo", "This runner is locked to Xero's demo company. Set XERO_ENVIRONMENT=demo.");
    }
    if (env.XERO_ALLOW_DEMO_WRITES !== "true") {
        throw new XeroContractError("xero_demo_writes_not_enabled", "Demo-company accounting writes require XERO_ALLOW_DEMO_WRITES=true.");
    }
    if (!env.XERO_CLIENT_ID || !env.XERO_CLIENT_SECRET) {
        throw new XeroContractError("xero_auth_unconfigured", "XERO_CLIENT_ID and XERO_CLIENT_SECRET are required.");
    }
    if (env.XERO_TENANT_ID) {
        throw new XeroContractError("xero_unexpected_tenant_id", "XERO_TENANT_ID must be unset for the single-organisation Custom Connection runner.");
    }
    if (env.XERO_ALLOW_PRODUCTION_WRITES === "true" || env.STRIPE_EXPECT_LIVEMODE === "true") {
        throw new XeroContractError("xero_demo_mode_conflict", "Demo Xero writes cannot run with production billing mode enabled.");
    }
    return {
        environment: "demo",
        authMode: "custom_connection",
        clientId: env.XERO_CLIENT_ID,
        clientSecret: env.XERO_CLIENT_SECRET,
        scopes: SCOPES,
    };
}
export function readXeroProductionConfig(env = process.env) {
    if (env.XERO_ENVIRONMENT !== "production") {
        throw new XeroContractError("xero_environment_not_production", "Production Xero writes require XERO_ENVIRONMENT=production.");
    }
    if (env.XERO_ALLOW_PRODUCTION_WRITES !== "true") {
        throw new XeroContractError("xero_production_writes_not_enabled", "Production Xero writes require XERO_ALLOW_PRODUCTION_WRITES=true.");
    }
    if (env.XERO_ALLOW_DEMO_WRITES === "true" || env.STRIPE_EXPECT_LIVEMODE !== "true") {
        throw new XeroContractError("xero_production_mode_conflict", "Production Xero writes require production billing mode and cannot enable demo writes.");
    }
    if (env.XERO_AUTH_MODE !== "custom_connection") {
        throw new XeroContractError("xero_production_auth_mode_invalid", "Production Xero writes require the explicitly selected custom_connection auth mode.");
    }
    if (!env.XERO_CLIENT_ID || !env.XERO_CLIENT_SECRET) {
        throw new XeroContractError("xero_auth_unconfigured", "Production Xero credentials are required.");
    }
    if (env.XERO_TENANT_ID) {
        throw new XeroContractError("xero_unexpected_tenant_id", "XERO_TENANT_ID must be unset for the single-organisation Custom Connection runner.");
    }
    if (!env.XERO_EXPECTED_ORGANISATION_ID || !UUID.test(env.XERO_EXPECTED_ORGANISATION_ID)) {
        throw new XeroContractError("xero_expected_organisation_unconfigured", "A valid expected production Xero organisation ID is required.");
    }
    if (!env.XERO_EXPECTED_LEGAL_NAME?.trim()) {
        throw new XeroContractError("xero_expected_legal_name_unconfigured", "The expected production Xero legal name is required.");
    }
    if (!env.XERO_EXPECTED_CLEARING_ACCOUNT_ID || !UUID.test(env.XERO_EXPECTED_CLEARING_ACCOUNT_ID)) {
        throw new XeroContractError("xero_expected_clearing_account_unconfigured", "A valid approved production Xero clearing account ID is required.");
    }
    if (!env.STRIPE_EXPECTED_ACCOUNT_ID || !STRIPE_ACCOUNT_ID.test(env.STRIPE_EXPECTED_ACCOUNT_ID)) {
        throw new XeroContractError("stripe_expected_account_unconfigured", "A valid expected production Stripe account ID is required.");
    }
    if (env.XERO_EXPECTED_BASE_CURRENCY !== "AUD") {
        throw new XeroContractError("xero_expected_currency_invalid", "Production Xero writes require the explicitly expected AUD base currency.");
    }
    return {
        environment: "production",
        authMode: "custom_connection",
        clientId: env.XERO_CLIENT_ID,
        clientSecret: env.XERO_CLIENT_SECRET,
        expectedOrganisationId: env.XERO_EXPECTED_ORGANISATION_ID,
        expectedLegalName: env.XERO_EXPECTED_LEGAL_NAME.trim(),
        expectedBaseCurrency: "AUD",
        expectedClearingAccountId: env.XERO_EXPECTED_CLEARING_ACCOUNT_ID,
        expectedStripeAccountId: env.STRIPE_EXPECTED_ACCOUNT_ID,
        scopes: SCOPES,
    };
}
export function readXeroRunnerConfig(env = process.env) {
    if (env.XERO_ENVIRONMENT === "demo")
        return readXeroDemoConfig(env);
    if (env.XERO_ENVIRONMENT === "production")
        return readXeroProductionConfig(env);
    throw new XeroContractError("xero_environment_invalid", "XERO_ENVIRONMENT must be exactly demo or production.");
}
export function createConfiguredXeroDemoClient(env = process.env, fetchImpl = fetch) {
    const config = readXeroDemoConfig(env);
    const tokenProvider = createCustomConnectionTokenProvider(config, fetchImpl);
    return new XeroHttpClient({ tokenProvider, fetchImpl });
}
export function createConfiguredXeroClient(env = process.env, fetchImpl = fetch) {
    const config = readXeroRunnerConfig(env);
    const tokenProvider = createCustomConnectionTokenProvider(config, fetchImpl);
    return new XeroHttpClient({ tokenProvider, fetchImpl });
}
export async function assertXeroDemoCompany(client) {
    return assertXeroOrganisation(client, { environment: "demo" });
}
export async function assertXeroOrganisation(client, config) {
    const organisationResponse = await client.get("/Organisation");
    const organisations = collection(organisationResponse, "Organisations");
    if (organisations.length !== 1) {
        throw new XeroContractError("xero_organisation_invalid", "Xero did not return exactly one connected organisation.");
    }
    const organisation = organisations[0];
    if (config.environment === "demo") {
        if (organisation.IsDemoCompany !== true) {
            throw new XeroContractError("xero_live_organisation_blocked", "The connected Xero organisation is not a Demo Company. No job was claimed.");
        }
        if (organisation.BaseCurrency !== "AUD") {
            throw new XeroContractError("xero_demo_currency_mismatch", "The connected Xero Demo Company does not use the approved AUD base currency.");
        }
        if (organisation.OrganisationStatus !== "ACTIVE") {
            throw new XeroContractError("xero_demo_organisation_inactive", "The connected Xero Demo Company is not active.");
        }
    }
    else {
        if (organisation.IsDemoCompany !== false) {
            throw new XeroContractError("xero_production_demo_blocked", "The connected Xero organisation is not an approved production organisation. No job was claimed.");
        }
        if (organisation.OrganisationID !== config.expectedOrganisationId) {
            throw new XeroContractError("xero_production_organisation_mismatch", "The connected Xero organisation does not match the approved production organisation. No job was claimed.");
        }
        if (organisation.LegalName !== config.expectedLegalName) {
            throw new XeroContractError("xero_production_legal_name_mismatch", "The connected Xero organisation legal identity is not approved. No job was claimed.");
        }
        if (organisation.BaseCurrency !== config.expectedBaseCurrency) {
            throw new XeroContractError("xero_production_currency_mismatch", "The connected Xero organisation base currency is not approved. No job was claimed.");
        }
        if (organisation.OrganisationStatus !== "ACTIVE") {
            throw new XeroContractError("xero_production_organisation_inactive", "The connected Xero organisation is not active. No job was claimed.");
        }
    }
    const actionsResponse = await client.get("/Organisation/Actions");
    const actions = collection(actionsResponse, "Actions");
    for (const required of ["CreateApprovedInvoice", "CreateInvoicePayment"]) {
        const action = actions.find((candidate) => candidate.Name === required);
        if (action?.Status !== "ALLOWED") {
            throw new XeroContractError("xero_action_not_allowed", "The connected Xero organisation does not allow every required accounting action. No job was claimed.");
        }
    }
    if (config.environment === "production") {
        const accountResponse = await client.get(`/Accounts/${config.expectedClearingAccountId}`);
        const accounts = collection(accountResponse, "Accounts");
        const account = accounts[0];
        if (accounts.length !== 1 || account.AccountID !== config.expectedClearingAccountId || account.Type !== "BANK" || account.Status !== "ACTIVE") {
            throw new XeroContractError("xero_production_clearing_account_mismatch", "The approved production Xero clearing account is unavailable. No job was claimed.");
        }
    }
}
function collection(value, key) {
    if (!value || typeof value !== "object")
        return [];
    const candidate = value[key];
    return Array.isArray(candidate) ? candidate : [];
}
