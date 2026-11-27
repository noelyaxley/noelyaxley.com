import { z } from "zod";

const stripeServerKeySchema = z.string().regex(/^(?:sk|rk)_(?:test|live)_/);
const stripePublishableKeySchema = z.string().regex(/^pk_(?:test|live)_/);

const serverConfigSchema = z.object({
  DATABASE_URL: z.string().min(1),
  STRIPE_SECRET_KEY: stripeServerKeySchema,
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_EXPECT_LIVEMODE: z.enum(["true", "false"]).transform((value) => value === "true"),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: stripePublishableKeySchema,
  BILLING_SESSION_SECRET: z.string().min(32),
  BILLING_BASE_URL: z.string().url(),
  BILLING_CRON_SECRET: z.string().min(32),
}).superRefine((config, context) => {
  const expectedMode = config.STRIPE_EXPECT_LIVEMODE ? "live" : "test";

  if (!config.STRIPE_SECRET_KEY.startsWith(`sk_${expectedMode}_`) && !config.STRIPE_SECRET_KEY.startsWith(`rk_${expectedMode}_`)) {
    context.addIssue({ code: "custom", path: ["STRIPE_SECRET_KEY"], message: "does not match STRIPE_EXPECT_LIVEMODE" });
  }
  if (!config.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith(`pk_${expectedMode}_`)) {
    context.addIssue({ code: "custom", path: ["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"], message: "does not match STRIPE_EXPECT_LIVEMODE" });
  }
});

export type BillingConfig = z.infer<typeof serverConfigSchema>;

export function getBillingConfig(): BillingConfig {
  const parsed = serverConfigSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Billing is not configured: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  return parsed.data;
}

export function isBillingRuntimeConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return serverConfigSchema.safeParse(env).success;
}
