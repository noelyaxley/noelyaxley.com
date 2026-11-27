import Stripe from "stripe";

export const STRIPE_API_VERSION = "2026-11-18.endive" as const;

export interface StripeTransport {
  createCheckoutSession(params: Stripe.Checkout.SessionCreateParams, idempotencyKey: string): Promise<Stripe.Checkout.Session>;
  retrieveCheckoutSession(id: string): Promise<Stripe.Checkout.Session>;
  retrieveInvoice(id: string): Promise<Stripe.Invoice>;
  retrieveSubscription(id: string): Promise<Stripe.Subscription>;
  constructWebhookEvent(payload: string, signature: string, secret: string): Stripe.Event;
}

export class StripeSdkTransport implements StripeTransport {
  private readonly stripe: Stripe;
  constructor(secretKey: string) {
    this.stripe = new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION, typescript: true, maxNetworkRetries: 2 });
  }
  createCheckoutSession(params: Stripe.Checkout.SessionCreateParams, idempotencyKey: string) {
    return this.stripe.checkout.sessions.create(params, { idempotencyKey });
  }
  retrieveCheckoutSession(id: string) {
    return this.stripe.checkout.sessions.retrieve(id);
  }
  retrieveInvoice(id: string) {
    return this.stripe.invoices.retrieve(id, { expand: ["payments.data.payment.payment_intent"] });
  }
  retrieveSubscription(id: string) {
    return this.stripe.subscriptions.retrieve(id);
  }
  constructWebhookEvent(payload: string, signature: string, secret: string) {
    return this.stripe.webhooks.constructEvent(payload, signature, secret);
  }
}

export const stripeId = (value: string | { id: string } | null | undefined): string | undefined =>
  typeof value === "string" ? value : value?.id;
