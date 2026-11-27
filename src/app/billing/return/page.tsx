import type { Metadata } from "next";
import { getBillingRuntime } from "@/lib/billing/runtime";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payment status", robots: { index: false, follow: false } };
export default async function BillingReturnPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams;
  let confirmed = false;
  if (sessionId) {
    try { confirmed = (await getBillingRuntime().store.getCheckoutStatus(sessionId))?.paymentState === "PAID"; } catch { /* neutral unavailable state */ }
  }
  return <main style={{ maxWidth: 720, margin: "0 auto", padding: 48 }}><h1>Payment status</h1>{confirmed
    ? <p>Payment is confirmed in the private billing ledger.</p>
    : <p>This return page is not proof of payment. We are waiting for Stripe&apos;s signed webhook confirmation. Do not submit a second payment while it is processing.</p>}</main>;
}
