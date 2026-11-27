import { afterEach, describe, expect, it, vi } from "vitest";
import { getBillingConfig, isBillingRuntimeConfigured } from "../../src/lib/billing/config";

const baseEnvironment = {
  DATABASE_URL: "postgres://billing:billing_local_only@localhost:55432/billing_test",
  STRIPE_SECRET_KEY: "sk_test_cli_placeholder",
  STRIPE_WEBHOOK_SECRET: "whsec_test_placeholder",
  STRIPE_EXPECT_LIVEMODE: "false",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_cli_placeholder",
  BILLING_SESSION_SECRET: "session-secret-placeholder-32-characters",
  BILLING_BASE_URL: "http://localhost:3000",
  BILLING_CRON_SECRET: "billing-cron-placeholder-32-characters",
} as const;

function configure(overrides: Partial<Record<keyof typeof baseEnvironment, string>> = {}) {
  for (const [name, value] of Object.entries({ ...baseEnvironment, ...overrides })) {
    vi.stubEnv(name, value);
  }
}

afterEach(() => vi.unstubAllEnvs());

describe("Stripe billing mode configuration", () => {
  it("reports incomplete scheduled runtime configuration without throwing or exposing values", () => {
    configure();
    expect(isBillingRuntimeConfigured()).toBe(true);

    vi.stubEnv("STRIPE_SECRET_KEY", "pending_owner_step_do_not_echo");

    expect(isBillingRuntimeConfigured()).toBe(false);
  });

  it.each(["sk_test_cli_placeholder", "rk_test_cli_placeholder"])("accepts the test-mode server key prefix %s", (serverKey) => {
    configure({ STRIPE_SECRET_KEY: serverKey });

    expect(getBillingConfig()).toMatchObject({
      STRIPE_SECRET_KEY: serverKey,
      STRIPE_EXPECT_LIVEMODE: false,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_cli_placeholder",
    });
  });

  it.each(["sk_live_build_placeholder", "rk_live_build_placeholder"])("accepts the live-mode server key prefix %s", (serverKey) => {
    configure({
      STRIPE_SECRET_KEY: serverKey,
      STRIPE_EXPECT_LIVEMODE: "true",
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_build_placeholder",
    });

    expect(getBillingConfig()).toMatchObject({
      STRIPE_SECRET_KEY: serverKey,
      STRIPE_EXPECT_LIVEMODE: true,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_build_placeholder",
    });
  });

  it.each([
    ["false", "sk_live_do_not_echo", "pk_test_cli_placeholder", "STRIPE_SECRET_KEY"],
    ["false", "rk_live_do_not_echo", "pk_test_cli_placeholder", "STRIPE_SECRET_KEY"],
    ["false", "sk_test_cli_placeholder", "pk_live_do_not_echo", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
    ["true", "sk_test_do_not_echo", "pk_live_build_placeholder", "STRIPE_SECRET_KEY"],
    ["true", "sk_live_build_placeholder", "pk_test_do_not_echo", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
  ] as const)("rejects a key that disagrees with expected livemode", (livemode, serverKey, publishableKey, field) => {
    configure({
      STRIPE_SECRET_KEY: serverKey,
      STRIPE_EXPECT_LIVEMODE: livemode,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: publishableKey,
    });

    expect(() => getBillingConfig()).toThrow(field);
    expect(() => getBillingConfig()).not.toThrow(serverKey);
    expect(() => getBillingConfig()).not.toThrow(publishableKey);
  });

  it.each([
    ["secret_do_not_echo", "pk_test_cli_placeholder", "STRIPE_SECRET_KEY"],
    ["sk_test_cli_placeholder", "publishable_do_not_echo", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
  ] as const)("rejects an unsupported Stripe key prefix without exposing the value", (serverKey, publishableKey, field) => {
    configure({ STRIPE_SECRET_KEY: serverKey, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: publishableKey });

    expect(() => getBillingConfig()).toThrow(field);
    expect(() => getBillingConfig()).not.toThrow(serverKey);
    expect(() => getBillingConfig()).not.toThrow(publishableKey);
  });
});
