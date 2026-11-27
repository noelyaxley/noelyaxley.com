import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { BillingService } from "./service";
import { BillingStore } from "./store";
import type { StripeTransport } from "./stripe";

const handled = new Set([
  "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired",
  "invoice.finalized", "invoice.paid", "invoice.payment_failed", "customer.subscription.updated", "customer.subscription.deleted",
]);

export class StripeWebhookVerificationError extends Error {}

export async function receiveStripeWebhook(input: {
  rawBody: string; signature: string; signingSecret: string; expectedLivemode: boolean; stripe: StripeTransport; store: BillingStore;
}): Promise<{ duplicate: boolean; eventId: string }> {
  let event: Stripe.Event;
  try { event = input.stripe.constructWebhookEvent(input.rawBody, input.signature, input.signingSecret); }
  catch { throw new StripeWebhookVerificationError("Stripe webhook signature verification failed"); }
  if (event.livemode !== input.expectedLivemode) throw new StripeWebhookVerificationError("Stripe event livemode did not match this environment");
  const object = event.data.object as { id?: string };
  const stored = await input.store.ingestWebhook({
    id: event.id, type: event.type, objectId: object.id ?? event.id,
    payloadSha256: createHash("sha256").update(input.rawBody).digest("hex"), payload: event,
  });
  return { duplicate: stored.duplicate, eventId: stored.id };
}

export async function processNextStripeWebhook(input: {
  store: BillingStore; stripe: StripeTransport; service: BillingService;
}): Promise<boolean> {
  const job = await input.store.claimWebhook();
  if (!job) return false;
  try {
    if (!handled.has(String(job.event_type))) {
      await input.store.finishWebhook(String(job.id), String(job.lease_token), "IGNORED");
      return true;
    }
    const event = job.payload as Stripe.Event;
    const eventType = String(job.event_type);
    if (eventType.startsWith("checkout.session.")) {
      const current = await input.stripe.retrieveCheckoutSession(String(job.object_id));
      if (eventType === "checkout.session.expired") await input.store.markCheckoutUnavailable(current.id, "EXPIRED");
      else if (eventType === "checkout.session.async_payment_failed") await input.store.markCheckoutUnavailable(current.id, "FAILED");
      else await input.service.processCheckoutSession(current);
    } else if (eventType.startsWith("invoice.")) {
      const invoice = await input.stripe.retrieveInvoice(String(job.object_id));
      const state = eventType === "invoice.paid" ? "PAID" : eventType === "invoice.payment_failed" ? "PAYMENT_FAILED" : "FINALIZED";
      await input.service.processInvoice(invoice, state);
    } else if (eventType.startsWith("customer.subscription.")) {
      const snapshot = event.data.object as Stripe.Subscription;
      await input.service.processSubscription(snapshot);
    }
    await input.store.finishWebhook(String(job.id), String(job.lease_token), "PROCESSED");
    return true;
  } catch (error) {
    await input.store.failWebhook(String(job.id), String(job.lease_token), error instanceof Error ? error.message : "Webhook processing failed");
    throw error;
  }
}
