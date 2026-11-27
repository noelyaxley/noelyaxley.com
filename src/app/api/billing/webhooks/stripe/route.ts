import { after, NextResponse } from "next/server";
import { getBillingRuntime } from "@/lib/billing/runtime";
import { processNextStripeWebhook, receiveStripeWebhook, StripeWebhookVerificationError } from "@/lib/billing/webhooks";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature" }, { status: 400 });
  const runtime = getBillingRuntime();
  try {
    const received = await receiveStripeWebhook({ rawBody: await request.text(), signature, signingSecret: runtime.config.STRIPE_WEBHOOK_SECRET, expectedLivemode: runtime.config.STRIPE_EXPECT_LIVEMODE, stripe: runtime.stripe, store: runtime.store });
    if (!received.duplicate) after(() => processNextStripeWebhook(runtime).catch(() => undefined));
    return NextResponse.json({ received: true, duplicate: received.duplicate });
  } catch (error) {
    if (error instanceof StripeWebhookVerificationError) return NextResponse.json({ error: "Invalid webhook" }, { status: 400 });
    return NextResponse.json({ error: "Webhook storage unavailable" }, { status: 500 });
  }
}
