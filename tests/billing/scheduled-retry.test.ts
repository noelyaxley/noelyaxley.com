import { afterEach, describe, expect, it, vi } from "vitest";
import { handleScheduledBillingRequest, type ScheduledBillingDependencies } from "../../src/lib/billing/scheduled-route";
import { runScheduledXeroAccounting } from "../../src/server/xero/scheduled.js";
import vercelConfig from "../../vercel.json";

function request(method: "GET" | "POST", secret: string) {
  return new Request("https://example.test/api/internal/billing/process-events", {
    method,
    headers: { authorization: `Bearer ${secret}` },
  });
}

function routeDependencies(overrides: Partial<ScheduledBillingDependencies> = {}): ScheduledBillingDependencies {
  return {
    isRuntimeConfigured: vi.fn(() => true),
    getRuntime: vi.fn(() => ({ marker: "runtime" }) as never),
    processWebhook: vi.fn(async () => false),
    runAccounting: vi.fn(async () => ({
      status: "disabled" as const,
      claimed: 0,
      succeeded: 0,
      retry: 0,
      reconciliationRequired: 0,
      deadLetter: 0,
    })),
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("scheduled billing route", () => {
  it("rejects a Vercel cron request before constructing any runtime", async () => {
    vi.stubEnv("CRON_SECRET", "vercel-cron-secret-placeholder-32-characters");
    const dependencies = routeDependencies();

    const response = await handleScheduledBillingRequest(request("GET", "wrong-secret-placeholder-32-characters"), dependencies);

    expect(response.status).toBe(401);
    expect(dependencies.getRuntime).not.toHaveBeenCalled();
    expect(dependencies.processWebhook).not.toHaveBeenCalled();
    expect(dependencies.runAccounting).not.toHaveBeenCalled();
  });

  it("returns an inert success before runtime construction when production billing is incomplete", async () => {
    const secret = "vercel-cron-secret-placeholder-32-characters";
    vi.stubEnv("CRON_SECRET", secret);
    const dependencies = routeDependencies({
      isRuntimeConfigured: vi.fn(() => false),
    });

    const response = await handleScheduledBillingRequest(request("GET", secret), dependencies);

    expect(response.status).toBe(200);
    expect(dependencies.getRuntime).not.toHaveBeenCalled();
    expect(dependencies.processWebhook).not.toHaveBeenCalled();
    expect(dependencies.runAccounting).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      status: "disabled",
      stripeEvents: { processed: 0, status: "disabled" },
      xeroAccounting: {
        status: "disabled",
        claimed: 0,
        succeeded: 0,
        retry: 0,
        reconciliationRequired: 0,
        deadLetter: 0,
      },
    });
  });

  it("does not accept the manual POST secret for a scheduled GET", async () => {
    const secret = "billing-cron-secret-placeholder-32-characters";
    vi.stubEnv("BILLING_CRON_SECRET", secret);
    vi.stubEnv("CRON_SECRET", "");
    const dependencies = routeDependencies();

    const response = await handleScheduledBillingRequest(request("GET", secret), dependencies);

    expect(response.status).toBe(401);
    expect(dependencies.getRuntime).not.toHaveBeenCalled();
  });

  it("uses CRON_SECRET for GET and drains both queues after authentication", async () => {
    const secret = "vercel-cron-secret-placeholder-32-characters";
    vi.stubEnv("CRON_SECRET", secret);
    const processWebhook = vi.fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const dependencies = routeDependencies({ processWebhook });

    const response = await handleScheduledBillingRequest(request("GET", secret), dependencies);

    expect(response.status).toBe(200);
    expect(dependencies.getRuntime).toHaveBeenCalledOnce();
    expect(processWebhook).toHaveBeenCalledTimes(2);
    expect(dependencies.runAccounting).toHaveBeenCalledOnce();
    await expect(response.json()).resolves.toMatchObject({
      stripeEvents: { processed: 1, status: "completed" },
      xeroAccounting: { status: "disabled", claimed: 0 },
    });
  });

  it("preserves BILLING_CRON_SECRET for the operator POST", async () => {
    const secret = "billing-cron-secret-placeholder-32-characters";
    vi.stubEnv("BILLING_CRON_SECRET", secret);
    const dependencies = routeDependencies();

    const response = await handleScheduledBillingRequest(request("POST", secret), dependencies);

    expect(response.status).toBe(200);
    expect(dependencies.getRuntime).toHaveBeenCalledOnce();
  });

  it("still attempts Xero work and reports failure when a signed Stripe event fails", async () => {
    const secret = "vercel-cron-secret-placeholder-32-characters";
    vi.stubEnv("CRON_SECRET", secret);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const dependencies = routeDependencies({
      processWebhook: vi.fn(async () => { throw new Error("do not expose this"); }),
    });

    const response = await handleScheduledBillingRequest(request("GET", secret), dependencies);

    expect(response.status).toBe(500);
    expect(dependencies.runAccounting).toHaveBeenCalledOnce();
    expect(await response.text()).not.toContain("do not expose this");
    expect(log).toHaveBeenCalledWith("Scheduled Stripe webhook drain failed.");
  });

  it("configures the supported production GET schedules every ten minutes", () => {
    // The daily lead-sequence cron is asserted in tests/lead-sequence/cron.test.ts.
    expect(vercelConfig.crons.filter((cron) => cron.path.startsWith("/api/internal/"))).toEqual([
      {
        path: "/api/internal/billing/process-events",
        schedule: "*/10 * * * *",
      },
      {
        path: "/api/internal/leads/process-deliveries",
        schedule: "*/10 * * * *",
      },
      {
        path: "/api/internal/leads/process-receipts",
        schedule: "*/10 * * * *",
      },
    ]);
  });
});

describe("scheduled Xero drain", () => {
  it("returns zero work before configuration, provider, database, or lease access when disabled", async () => {
    const touched = vi.fn();

    const result = await runScheduledXeroAccounting({
      env: { XERO_ALLOW_PRODUCTION_WRITES: "false" },
      createStore: touched,
      readConfig: touched,
      createClient: touched,
      assertOrganisation: touched,
      createAdapter: touched,
      drain: touched,
    });

    expect(result).toEqual({
      status: "disabled",
      claimed: 0,
      succeeded: 0,
      retry: 0,
      reconciliationRequired: 0,
      deadLetter: 0,
    });
    expect(touched).not.toHaveBeenCalled();
  });

  it("preflights the exact production organisation before opening the pinned database", async () => {
    const calls: string[] = [];
    const config = {
      environment: "production",
      expectedStripeAccountId: "acct_approved",
      expectedOrganisationId: "11111111-1111-4111-8111-111111111111",
      expectedClearingAccountId: "22222222-2222-4222-8222-222222222222",
    };
    const close = vi.fn(async () => undefined);
    const createStore = vi.fn(async () => {
      calls.push("store");
      return { close };
    });

    const result = await runScheduledXeroAccounting({
      env: { XERO_ALLOW_PRODUCTION_WRITES: "true", DATABASE_URL: "postgres://production.invalid/billing" },
      createStore,
      readConfig: () => { calls.push("config"); return config; },
      createClient: () => { calls.push("client"); return { provider: "xero" }; },
      assertOrganisation: async () => { calls.push("preflight"); },
      createAdapter: () => ({ process: vi.fn() }),
      drain: async () => {
        calls.push("drain");
        return { claimed: 1, succeeded: 1, retry: 0, reconciliationRequired: 0, deadLetter: 0 };
      },
      createLeaseId: () => "lease-id",
    });

    expect(calls).toEqual(["config", "client", "preflight", "store", "drain"]);
    expect(createStore).toHaveBeenCalledWith({
      databaseUrl: "postgres://production.invalid/billing",
      environment: "production",
      expectedIdentity: {
        stripeAccountId: config.expectedStripeAccountId,
        xeroOrganisationId: config.expectedOrganisationId,
        xeroClearingAccountId: config.expectedClearingAccountId,
      },
    });
    expect(result).toMatchObject({ status: "completed", claimed: 1, succeeded: 1 });
    expect(close).toHaveBeenCalledOnce();
  });

  it("fails production configuration before provider or database access", async () => {
    const provider = vi.fn();
    const store = vi.fn();

    await expect(runScheduledXeroAccounting({
      env: { XERO_ALLOW_PRODUCTION_WRITES: "true", XERO_ENVIRONMENT: "demo" },
      createStore: store,
      readConfig: () => { throw new Error("production mode required"); },
      createClient: provider,
    })).rejects.toThrow("production mode required");

    expect(provider).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });
});
