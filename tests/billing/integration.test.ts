import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import type Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BillingService } from "@/lib/billing/service";
import { BillingStore } from "@/lib/billing/store";
import type { StripeTransport } from "@/lib/billing/stripe";
import { receiveStripeWebhook } from "@/lib/billing/webhooks";

const databaseUrl = process.env.TEST_DATABASE_URL ?? "postgres://billing:billing_local_only@localhost:55432/billing_test";
const parsedDatabaseUrl = new URL(databaseUrl);
if (!["127.0.0.1", "localhost", "[::1]"].includes(parsedDatabaseUrl.hostname) || parsedDatabaseUrl.port !== "55432" || parsedDatabaseUrl.pathname !== "/billing_test") {
  throw new Error("Integration tests require the loopback-only billing_test database on port 55432");
}
const testSchema = `billing_test_${randomUUID().replaceAll("-", "")}`;
const adminSql = postgres(databaseUrl, { max: 1 });
const sql = postgres(databaseUrl, { max: 8, connection: { search_path: testSchema } });
const store = new BillingStore(sql);
const baseUrl = "http://localhost:3000";

class MockStripe implements StripeTransport {
  creates: Array<{ params: Stripe.Checkout.SessionCreateParams; key: string }> = [];
  failNextCreate = false;
  sessions = new Map<string, Stripe.Checkout.Session>();
  invoices = new Map<string, Stripe.Invoice>();
  subscriptions = new Map<string, Stripe.Subscription>();
  event!: Stripe.Event;
  async createCheckoutSession(params: Stripe.Checkout.SessionCreateParams, key: string) {
    this.creates.push({ params: structuredClone(params), key });
    if (this.failNextCreate) { this.failNextCreate = false; throw new Error("simulated uncertain network result"); }
    const existing = [...this.sessions.values()].find((session) => session.metadata?.attempt === params.metadata?.attempt);
    if (existing) return existing;
    const session = {
      id: `cs_test_${this.sessions.size + 1}`, object: "checkout.session", status: "open", payment_status: "unpaid",
      mode: params.mode, client_secret: `secret_${this.sessions.size + 1}`, expires_at: params.expires_at!,
      metadata: params.metadata ?? {}, amount_total: params.line_items?.[0] && "price_data" in params.line_items[0] ? params.line_items[0].price_data?.unit_amount ?? null : null,
      currency: params.line_items?.[0] && "price_data" in params.line_items[0] ? params.line_items[0].price_data?.currency ?? null : null,
    } as unknown as Stripe.Checkout.Session;
    this.sessions.set(session.id, session); return session;
  }
  async retrieveCheckoutSession(id: string) { return this.sessions.get(id)!; }
  async retrieveInvoice(id: string) { return this.invoices.get(id)!; }
  async retrieveSubscription(id: string) { return this.subscriptions.get(id)!; }
  constructWebhookEvent() { return this.event; }
}

const future = (days = 2) => new Date(Date.now() + days * 86_400_000).toISOString();
const baseInput = {
  agreementNumber: "AG-100", version: 1, sellerConfigVersion: "approved-v1",
  seller: { legalName: "Approved Seller Pty Ltd", abn: "12345678901", statementDescriptor: "APPROVED SELLER" },
  clientLegalName: "Example Client Pty Ltd", clientEmail: "payer@example.test",
  signedDocumentHash: "a".repeat(64), signedDocumentReference: "envelope-100", acceptedAt: new Date().toISOString(), acceptedBy: "Approved Client",
  currency: "AUD", taxBasis: "GST_INCLUSIVE" as const, totalMinor: 10001,
  accounting: { xeroContactId: "contact-1", clearingAccountId: "clearing-1", salesAccountCode: "200", taxType: "OUTPUT", lineAmountTypes: "INCLUSIVE" as const, dueDays: 0 },
  termsUrl: "https://example.test/terms", privacyUrl: "https://example.test/privacy", supportEmail: "support@example.test", invitationExpiresAt: future(7),
};

beforeAll(async () => {
  await adminSql.unsafe(`CREATE SCHEMA "${testSchema}"`);
  await sql.unsafe(await readFile(resolve(process.cwd(), "db/migrations/0001_billing.sql"), "utf8"));
});
beforeEach(async () => {
  await sql.unsafe("TRUNCATE billing_rate_limits, accounting_sync_jobs, webhook_events, acceptance_events, subscription_periods, subscriptions, checkout_sessions, private_invitations, payment_obligations, agreements RESTART IDENTITY CASCADE");
});
afterAll(async () => {
  await sql.end();
  await adminSql.unsafe(`DROP SCHEMA "${testSchema}" CASCADE`);
  await adminSql.end();
});

describe("fixed milestone", () => {
  it("reuses one exact Checkout request after an uncertain response and creates the odd-cent completion remainder only after acceptance", async () => {
    const stripe = new MockStripe();
    const service = new BillingService(store, stripe, baseUrl);
    const issued = await service.issueAgreement({ ...baseInput, kind: "FIXED_MILESTONE", description: "Commencement payment", depositXeroInvoiceId: "xero-deposit", depositXeroInvoiceNumber: "INV-100" });
    const invitation = await store.authenticateInvitation(issued.paymentUrlToken, baseInput.clientEmail);
    expect(invitation).not.toBeNull();
    stripe.failNextCreate = true;
    await expect(service.createOrReuseCheckout(invitation!.id)).rejects.toThrow("uncertain");
    const checkout = await service.createOrReuseCheckout(invitation!.id);
    expect(checkout.clientSecret).toBe("secret_1");
    expect(stripe.creates).toHaveLength(2);
    expect(stripe.creates[0]).toEqual(stripe.creates[1]);
    expect(stripe.creates[0].params.line_items?.[0]).toMatchObject({ price_data: { unit_amount: 5000, currency: "aud" } });

    const open = stripe.sessions.get("cs_test_1")!;
    const paid = { ...open, status: "complete", payment_status: "paid", payment_intent: "pi_fixed_1", customer: "cus_1" } as Stripe.Checkout.Session;
    stripe.sessions.set(paid.id, paid);
    await service.processCheckoutSession(paid);
    await service.processCheckoutSession(paid);
    await expect(service.createOrReuseCheckout(invitation!.id)).rejects.toThrow("already complete");
    expect(stripe.creates).toHaveLength(2);
    const [{ count: paymentJobs }] = await sql`SELECT count(*)::int count FROM accounting_sync_jobs`;
    expect(paymentJobs).toBe(1);

    const ready = await store.markReadyForAcceptance({ agreementId: issued.agreementId, deliverableVersion: "build-1", criteria: ["The agreed workflow completes"], evidenceReference: "demo-1", expiresAt: future(5) });
    const acceptanceInvitation = await store.authenticateInvitation(ready.acceptanceUrlToken, baseInput.clientEmail);
    const accepted = await store.recordAcceptance({ token: ready.acceptanceUrlToken, invitationId: acceptanceInvitation!.id, email: baseInput.clientEmail, decision: "ACCEPTED", expiresAt: future(7) });
    expect(accepted.paymentUrlToken).toBeTruthy();
    const [completion] = await sql`SELECT amount_minor, state FROM payment_obligations WHERE agreement_id=${issued.agreementId} AND code='M1_COMPLETION'`;
    expect(Number(completion.amount_minor)).toBe(5001);
    expect(completion.state).toBe("LOCKED");
  });

  it("does not unlock completion when the client requests criterion changes", async () => {
    const service = new BillingService(store, new MockStripe(), baseUrl);
    const issued = await service.issueAgreement({ ...baseInput, kind: "FIXED_MILESTONE", description: "Commencement", depositXeroInvoiceId: "xero", depositXeroInvoiceNumber: "INV" });
    await sql`UPDATE payment_obligations SET state='PAID' WHERE agreement_id=${issued.agreementId} AND code='M1_DEPOSIT'`;
    const ready = await store.markReadyForAcceptance({ agreementId: issued.agreementId, deliverableVersion: "v1", criteria: ["Criterion A"], evidenceReference: "evidence", expiresAt: future() });
    const invite = await store.authenticateInvitation(ready.acceptanceUrlToken, baseInput.clientEmail);
    await store.recordAcceptance({ token: ready.acceptanceUrlToken, invitationId: invite!.id, email: baseInput.clientEmail, decision: "CHANGES_REQUIRED", note: "Criterion A failed", expiresAt: future() });
    const [{ count }] = await sql`SELECT count(*)::int count FROM payment_obligations WHERE agreement_id=${issued.agreementId} AND code='M1_COMPLETION'`;
    expect(count).toBe(0);
  });

  it("creates a new stable attempt only after Stripe confirms the previous Session expired", async () => {
    const stripe = new MockStripe();
    const service = new BillingService(store, stripe, baseUrl);
    const issued = await service.issueAgreement({ ...baseInput, agreementNumber: "AG-EXPIRED", kind: "FIXED_MILESTONE", description: "Commencement", depositXeroInvoiceId: "xero", depositXeroInvoiceNumber: "INV" });
    const invite = await store.authenticateInvitation(issued.paymentUrlToken, baseInput.clientEmail);
    await service.createOrReuseCheckout(invite!.id);
    stripe.sessions.set("cs_test_1", { ...stripe.sessions.get("cs_test_1")!, status: "expired", client_secret: null } as Stripe.Checkout.Session);
    const retried = await service.createOrReuseCheckout(invite!.id);
    expect(retried.clientSecret).toBe("secret_2");
    expect(stripe.creates).toHaveLength(2);
    expect(stripe.creates[0].key).not.toBe(stripe.creates[1].key);
  });
});

describe("weekly subscription and accounting outbox", () => {
  it("anchors a full prepaid week, validates paid receipt evidence, and hydrates dependent Xero payment work", async () => {
    const stripe = new MockStripe();
    const service = new BillingService(store, stripe, baseUrl);
    const anchor = future(3);
    const issued = await service.issueAgreement({ ...baseInput, agreementNumber: "WK-1", totalMinor: 11000, kind: "WEEKLY", description: "Weekly development", weeklyAmountMinor: 11000, xeroLineAmountMinor: 11000, serviceWeekAnchorAt: anchor });
    const invite = await store.authenticateInvitation(issued.paymentUrlToken, baseInput.clientEmail);
    await service.createOrReuseCheckout(invite!.id);
    expect(stripe.creates[0].params).toMatchObject({ mode: "subscription", subscription_data: { billing_cycle_anchor: Math.floor(new Date(anchor).getTime() / 1000), proration_behavior: "none" } });
    const open = stripe.sessions.get("cs_test_1")!;
    stripe.subscriptions.set("sub_1", { id: "sub_1", customer: "cus_1", status: "active", billing_cycle_anchor: Math.floor(new Date(anchor).getTime() / 1000), cancel_at_period_end: false } as Stripe.Subscription);
    await service.processCheckoutSession({ ...open, status: "complete", subscription: "sub_1" } as Stripe.Checkout.Session);
    const periodStart = new Date(anchor);
    const periodEnd = new Date(periodStart.getTime() + 7 * 86_400_000);
    const invoice = {
      id: "in_1", parent: { subscription_details: { subscription: "sub_1", metadata: {} }, type: "subscription_details", quote_details: null },
      period_start: Math.floor(periodStart.getTime() / 1000) - 3600, period_end: Math.floor(periodEnd.getTime() / 1000) + 3600,
      lines: { data: [{ period: { start: Math.floor(periodStart.getTime() / 1000), end: Math.floor(periodEnd.getTime() / 1000) }, parent: { type: "subscription_item_details", subscription_item_details: { proration: false } } }] },
      amount_due: 11000, amount_paid: 11000,
      currency: "aud", status: "paid", status_transitions: { paid_at: Math.floor(periodStart.getTime() / 1000) },
      payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: "pi_week_1" } }] },
    } as unknown as Stripe.Invoice;
    await service.processInvoice(invoice, "FINALIZED");
    await service.processInvoice(invoice, "PAID");
    const [{ count }] = await sql`SELECT count(*)::int count FROM accounting_sync_jobs`;
    expect(count).toBe(2);
    const jobs = store.createXeroAccountingJobStore();
    const ensure = await jobs.claimNext({ leaseOwner: "worker-a", leaseMs: 1000 });
    expect(ensure?.action).toBe("ENSURE_INVOICE");
    await jobs.markSucceeded({ jobId: ensure!.id, leaseOwner: "worker-a", result: { xeroInvoiceId: "xero-week-1" } });
    const payment = await jobs.claimNext({ leaseOwner: "worker-a", leaseMs: 1000 });
    expect(payment?.payload).toMatchObject({ action: "APPLY_PAYMENT", xeroInvoiceId: "xero-week-1", amountMinor: 11000 });
  });

  it("rejects a paid label without paid invoice receipt evidence", async () => {
    const service = new BillingService(store, new MockStripe(), baseUrl);
    const bad = { id: "in_bad", parent: { subscription_details: { subscription: "sub_missing" } }, status: "paid", amount_paid: 100, amount_due: 100,
      lines: { data: [{ period: { start: 1, end: 2 }, parent: { type: "subscription_item_details", subscription_item_details: { proration: false } } }] }, payments: { data: [] } } as unknown as Stripe.Invoice;
    await expect(service.processInvoice(bad, "PAID")).rejects.toThrow("receipt evidence");
  });

  it("ignores a zero setup invoice instead of opening a service week", async () => {
    const service = new BillingService(store, new MockStripe(), baseUrl);
    const zero = { id: "in_zero", parent: { subscription_details: { subscription: "sub_missing" } }, amount_due: 0 } as unknown as Stripe.Invoice;
    await service.processInvoice(zero, "PAID");
    const [{ count }] = await sql`SELECT count(*)::int count FROM subscription_periods`;
    expect(count).toBe(0);
  });

  it("rejects stale lease owners after another worker reclaims the job", async () => {
    await sql`INSERT INTO accounting_sync_jobs (source_type, source_id, source_provider, source_object_id, action, payload, dedupe_key) VALUES ('subscription_period', gen_random_uuid(), 'stripe', 'in_lease', 'ENSURE_INVOICE', ${sql.json({ version: 1, action: "ENSURE_INVOICE" })}, 'lease-test')`;
    const jobs = store.createXeroAccountingJobStore();
    const first = await jobs.claimNext({ leaseOwner: "stale", leaseMs: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = await jobs.claimNext({ leaseOwner: "current", leaseMs: 1000 });
    expect(second?.id).toBe(first?.id);
    await expect(jobs.markRetry({ jobId: first!.id, leaseOwner: "stale", errorCode: "STALE", errorText: "stale", nextAttemptAt: new Date() })).rejects.toThrow("lease");
  });
});

describe("webhook envelope", () => {
  it("rejects livemode mismatch and deduplicates the same provider event ID", async () => {
    const stripe = new MockStripe();
    stripe.event = { id: "evt_1", type: "checkout.session.completed", livemode: true, data: { object: { id: "cs_1" } } } as Stripe.Event;
    await expect(receiveStripeWebhook({ rawBody: "{}", signature: "sig", signingSecret: "secret", expectedLivemode: false, stripe, store })).rejects.toThrow("livemode");
    stripe.event = { ...stripe.event, livemode: false };
    expect((await receiveStripeWebhook({ rawBody: "{}", signature: "sig", signingSecret: "secret", expectedLivemode: false, stripe, store })).duplicate).toBe(false);
    expect((await receiveStripeWebhook({ rawBody: "{}", signature: "sig", signingSecret: "secret", expectedLivemode: false, stripe, store })).duplicate).toBe(true);
  });

  it("reclaims a crashed webhook lease and rejects the stale generation", async () => {
    const stripe = new MockStripe();
    stripe.event = { id: "evt_lease", type: "unknown.event", livemode: false, data: { object: { id: "obj_lease" } } } as unknown as Stripe.Event;
    await receiveStripeWebhook({ rawBody: "{}", signature: "sig", signingSecret: "secret", expectedLivemode: false, stripe, store });
    const first = await store.claimWebhook(1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = await store.claimWebhook(1000);
    expect(second?.id).toBe(first?.id);
    await expect(store.finishWebhook(String(first!.id), String(first!.lease_token), "IGNORED")).rejects.toThrow("lease");
    await store.finishWebhook(String(second!.id), String(second!.lease_token), "IGNORED");
  });
});

describe("private endpoint rate limiting", () => {
  it("persists the request window and rejects excess attempts", async () => {
    await store.enforceRateLimit("test", "subject", 2, 600);
    await store.enforceRateLimit("test", "subject", 2, 600);
    await expect(store.enforceRateLimit("test", "subject", 2, 600)).rejects.toThrow("Too many");
  });
});
