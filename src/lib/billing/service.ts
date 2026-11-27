import type Stripe from "stripe";
import { z } from "zod";
import { BillingStore } from "./store";
import type { StripeTransport } from "./stripe";
import { stripeId } from "./stripe";
import type { IssueAgreement } from "./types";

const sellerSchema = z.object({
  legalName: z.string().min(2), tradingName: z.string().min(2).optional(), abn: z.string().min(8).optional(), statementDescriptor: z.string().min(5).max(22),
});
const accountingSchema = z.object({
  xeroContactId: z.string().min(1), clearingAccountId: z.string().min(1), salesAccountCode: z.string().min(1), taxType: z.string().min(1).optional(),
  lineAmountTypes: z.enum(["INCLUSIVE", "EXCLUSIVE", "NO_TAX"]), dueDays: z.number().int().min(0).max(90),
});
const base = z.object({
  agreementNumber: z.string().min(1), version: z.number().int().positive(), sellerConfigVersion: z.string().min(1), seller: sellerSchema,
  clientLegalName: z.string().min(2), clientEmail: z.email(), signedDocumentHash: z.string().regex(/^[a-f0-9]{64}$/),
  signedDocumentReference: z.string().min(1), acceptedAt: z.iso.datetime(), acceptedBy: z.string().min(2), currency: z.string().regex(/^[A-Z]{3}$/),
  taxBasis: z.enum(["GST_INCLUSIVE", "GST_EXCLUSIVE", "NO_GST"]), totalMinor: z.number().int().positive(), accounting: accountingSchema,
  termsUrl: z.url(), privacyUrl: z.url(), supportEmail: z.email(), invitationExpiresAt: z.iso.datetime(), description: z.string().min(3),
});
const issueSchema = z.discriminatedUnion("kind", [
  base.extend({ kind: z.literal("FIXED_MILESTONE"), depositXeroInvoiceId: z.string().min(1), depositXeroInvoiceNumber: z.string().min(1) }),
  base.extend({ kind: z.literal("WEEKLY"), weeklyAmountMinor: z.number().int().positive(), xeroLineAmountMinor: z.number().int().positive(), serviceWeekAnchorAt: z.iso.datetime() }),
]);

export class BillingService {
  constructor(private readonly store: BillingStore, private readonly stripe: StripeTransport, private readonly baseUrl: string) {}

  async issueAgreement(raw: unknown) {
    const input = issueSchema.parse(raw) as IssueAgreement;
    if (input.currency !== "AUD") throw new Error("Billing v1 accepts AUD agreements only");
    if (input.taxBasis !== "NO_GST" && !input.seller.abn) throw new Error("GST agreements require the approved seller ABN");
    const expectedLineType = input.taxBasis === "GST_INCLUSIVE" ? "INCLUSIVE" : input.taxBasis === "GST_EXCLUSIVE" ? "EXCLUSIVE" : "NO_TAX";
    if (input.accounting.lineAmountTypes !== expectedLineType) throw new Error("Xero line treatment must match the accepted agreement tax basis");
    if (new Date(input.invitationExpiresAt) <= new Date()) throw new Error("Invitation expiry must be in the future");
    if (input.kind === "WEEKLY") {
      if (input.weeklyAmountMinor !== input.totalMinor) throw new Error("Weekly totalMinor must equal weeklyAmountMinor");
      if (input.accounting.lineAmountTypes !== "EXCLUSIVE" && input.xeroLineAmountMinor !== input.weeklyAmountMinor) {
        throw new Error("Inclusive and no-tax Xero line amounts must equal the Stripe gross amount");
      }
      if (new Date(input.serviceWeekAnchorAt).getTime() < Date.now() + 30 * 60_000) throw new Error("Weekly anchor must be at least 30 minutes in the future");
    }
    const result = await this.store.issueAgreement(input);
    return { ...result, paymentUrl: `${this.baseUrl}/pay/${result.paymentUrlToken}` };
  }

  async createOrReuseCheckout(invitationId: string): Promise<{ clientSecret: string }> {
    const row = await this.store.reserveCheckout(invitationId);
    try {
      if (row.stripe_session_id) {
        const existing = await this.stripe.retrieveCheckoutSession(String(row.stripe_session_id));
        if (existing.status === "open" && existing.client_secret) return { clientSecret: existing.client_secret };
        if (existing.status === "expired") {
          await this.store.markCheckoutUnavailable(existing.id, "EXPIRED");
          return this.createOrReuseCheckout(invitationId);
        }
        if (existing.status === "complete") {
          await this.processCheckoutSession(existing);
          throw new Error(existing.payment_status === "paid" ? "Payment is already confirmed" : "Payment was submitted and is still processing");
        }
        throw new Error("The existing Checkout attempt cannot be safely replaced");
      }
      const invitationExpiry = new Date(String(row.invitation_expires_at)).getTime();
      const expiresAt = Math.min(invitationExpiry, Date.now() + 24 * 60 * 60_000);
      if (expiresAt < Date.now() + 30 * 60_000) throw new Error("Payment invitation expires too soon to open Checkout");
      const metadata = { agreement_id: String(row.id), obligation_id: String(row.obligation_id), attempt: String(row.attempt) };
      const common = {
        ui_mode: "embedded_page" as const,
        customer_email: String(row.client_email),
        client_reference_id: String(row.obligation_id),
        return_url: `${this.baseUrl}/billing/return?session_id={CHECKOUT_SESSION_ID}`,
        expires_at: Math.floor(expiresAt / 1000),
        metadata,
        line_items: [{
          quantity: 1,
          price_data: {
            currency: String(row.currency).toLowerCase(), unit_amount: Number(row.amount_minor),
            product_data: { name: String(row.obligation_description) },
          },
        }],
      } satisfies Partial<Stripe.Checkout.SessionCreateParams>;
      let params: Stripe.Checkout.SessionCreateParams;
      if (row.kind === "WEEKLY") {
        params = {
          ...common, mode: "subscription",
          line_items: [{ quantity: 1, price_data: { ...common.line_items![0].price_data!, recurring: { interval: "week", interval_count: 1 } } }],
          subscription_data: {
            billing_cycle_anchor: Math.floor(new Date(String(row.service_week_anchor_at)).getTime() / 1000),
            proration_behavior: "none", metadata,
          },
        };
      } else {
        params = { ...common, mode: "payment", payment_intent_data: { metadata } };
      }
      const idempotencyKey = `checkout:${String(row.obligation_id)}:v${String(row.obligation_version)}:a${String(row.attempt)}`;
      const prepared = await this.store.prepareCheckoutRequest({ checkoutId: String(row.checkout_id), idempotencyKey, params, expiresAt: new Date(expiresAt) });
      const created = await this.stripe.createCheckoutSession(prepared.params as Stripe.Checkout.SessionCreateParams, prepared.idempotencyKey);
      if (!created.client_secret) throw new Error("Stripe did not return an embedded Checkout client secret");
      await this.store.completeCheckoutReservation({ checkoutId: String(row.checkout_id), stripeSessionId: created.id, expiresAt: new Date(created.expires_at * 1000) });
      return { clientSecret: created.client_secret };
    } catch (error) { throw error; }
  }

  async acceptCompletion(input: { token: string; invitationId: string; email: string; decision: "ACCEPTED" | "CHANGES_REQUIRED"; note?: string; expiresAt: string }) {
    const result = await this.store.recordAcceptance(input);
    return result.paymentUrlToken ? { paymentUrl: `${this.baseUrl}/pay/${result.paymentUrlToken}` } : {};
  }

  async processCheckoutSession(session: Stripe.Checkout.Session): Promise<void> {
    const paymentIntentId = stripeId(session.payment_intent);
    if (session.mode === "payment" && session.payment_status === "paid" && paymentIntentId) {
      const obligationId = session.metadata?.obligation_id;
      if (!obligationId || session.amount_total == null || !session.currency) throw new Error("Stripe receipt is missing obligation reconciliation data");
      await this.store.applyPaidCheckout({
        stripeSessionId: session.id, paymentIntentId, paidAt: new Date(), customerId: stripeId(session.customer),
        amountTotal: session.amount_total, currency: session.currency, obligationId,
      });
    } else if (session.mode === "payment" && session.status === "complete") {
      await this.store.markCheckoutProcessing(session.id, session.payment_status);
    }
    if (session.mode === "subscription" && session.subscription) {
      const subscriptionId = stripeId(session.subscription)!;
      const subscription = await this.stripe.retrieveSubscription(subscriptionId);
      await this.store.upsertSubscriptionFromCheckout({
        stripeSessionId: session.id, stripeSubscriptionId: subscription.id, stripeCustomerId: stripeId(subscription.customer),
        status: subscription.status, anchor: new Date(subscription.billing_cycle_anchor * 1000),
      });
      await this.store.markCheckoutProcessing(session.id, session.payment_status);
    }
  }

  async processInvoice(invoice: Stripe.Invoice, state: "FINALIZED" | "PAID" | "PAYMENT_FAILED"): Promise<void> {
    const subscriptionId = stripeId(invoice.parent?.subscription_details?.subscription);
    if (!subscriptionId) return;
    if (invoice.amount_due === 0) return;
    const recurringLine = invoice.lines?.data.find((line) =>
      line.parent?.type === "subscription_item_details" && !line.parent.subscription_item_details?.proration,
    );
    if (!recurringLine) throw new Error("Stripe subscription invoice is missing its recurring service-period line");
    const paymentIntentId = stripeId(invoice.payments?.data.find((p) => p.status === "paid")?.payment.payment_intent);
    if (state === "PAID" && (invoice.status !== "paid" || invoice.amount_paid < invoice.amount_due || !paymentIntentId)) {
      throw new Error("Stripe invoice.paid did not contain confirmed paid receipt evidence");
    }
    await this.store.upsertSubscriptionPeriod({
      stripeSubscriptionId: subscriptionId, stripeInvoiceId: invoice.id, stripePaymentIntentId: paymentIntentId,
      periodStart: new Date(recurringLine.period.start * 1000), periodEnd: new Date(recurringLine.period.end * 1000),
      amountMinor: invoice.amount_due, currency: invoice.currency.toUpperCase(), state,
      paidAt: invoice.status_transitions.paid_at ? new Date(invoice.status_transitions.paid_at * 1000) : undefined,
    });
  }

  async processSubscription(subscription: Stripe.Subscription): Promise<void> {
    await this.store.updateSubscriptionState(subscription.id, subscription.status, subscription.cancel_at_period_end);
  }
}
