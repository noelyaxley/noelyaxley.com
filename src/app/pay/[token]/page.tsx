import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AcceptanceForm } from "@/components/billing/acceptance-form";
import { BillingEmbeddedCheckout } from "@/components/billing/embedded-checkout";
import { EmailGate } from "@/components/billing/email-gate";
import { getBillingRuntime } from "@/lib/billing/runtime";
import { verifyInvitationSession } from "@/lib/billing/tokens";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private agreement payment", robots: { index: false, follow: false } };
const money = (minor: number, currency: string) => new Intl.NumberFormat("en-AU", { style: "currency", currency }).format(minor / 100);

export default async function PrivatePaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let runtime: ReturnType<typeof getBillingRuntime>;
  try { runtime = getBillingRuntime(); } catch { notFound(); }
  const { config, store } = runtime;
  const invitation = await store.getInvitation(token);
  if (!invitation) notFound();
  const session = verifyInvitationSession((await cookies()).get("billing_invitation")?.value, config.BILLING_SESSION_SECRET);
  if (!session || session.invitationId !== String(invitation.id)) {
    return <PrivateShell><h1>Private agreement</h1><p>Confirm the client email before agreement details are shown.</p><EmailGate token={token} /></PrivateShell>;
  }
  const agreement = await store.getAgreementView(token, session.invitationId);
  if (!agreement) notFound();
  return (
    <PrivateShell>
      <p style={{ textTransform: "uppercase", letterSpacing: ".08em" }}>Private / {agreement.agreementNumber} / version {agreement.version}</p>
      <h1>{agreement.paymentDescription ?? "Milestone acceptance"}</h1>
      <dl style={{ display: "grid", gridTemplateColumns: "minmax(140px, 220px) 1fr", gap: 8 }}>
        <dt>Seller</dt><dd>{agreement.seller.legalName}{agreement.seller.abn ? ` / ABN ${agreement.seller.abn}` : ""}</dd>
        <dt>Client</dt><dd>{agreement.clientLegalName}</dd>
        <dt>Amount</dt><dd>{money(agreement.amountMinor, agreement.currency)} / {agreement.taxBasis.replaceAll("_", " ").toLowerCase()}</dd>
        {agreement.nextChargeAt && <><dt>First weekly anchor</dt><dd>{new Date(agreement.nextChargeAt).toLocaleString("en-AU", { timeZone: "Australia/Sydney", dateStyle: "long", timeStyle: "short" })}</dd></>}
      </dl>
      <p><a href={agreement.termsUrl}>Accepted terms</a> · <a href={agreement.privacyUrl}>Privacy</a> · <a href={`mailto:${agreement.supportEmail}`}>Support</a></p>
      {agreement.purpose === "PAYMENT" ? (
        <section aria-label="Secure payment"><h2>Secure payment</h2><p>The amount is fixed by the accepted agreement. Payment is not treated as paid until the signed Stripe webhook is processed.</p>
          {agreement.paymentState === "PAID" ? <p><strong>Payment confirmed.</strong> The ledger has recorded the signed Stripe confirmation.</p>
            : agreement.paymentState === "LOCKED" ? <p>The completion amount is accepted but not payable until the authorised invoice is attached.</p>
            : agreement.paymentState === "PROCESSING" ? <p>{agreement.kind === "WEEKLY" ? "The weekly subscription is scheduled. The first service week opens only after its Stripe invoice is paid." : "Stripe is processing this payment. Do not make another payment."}</p>
            : <BillingEmbeddedCheckout token={token} publishableKey={config.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY} />}
        </section>
      ) : (
        <section aria-label="Milestone acceptance"><h2>Acceptance criteria</h2><p>Deliverable version: {agreement.deliverableVersion}</p><ol>{agreement.acceptanceCriteria?.map((criterion) => <li key={criterion}>{criterion}</li>)}</ol><p>Evidence: {agreement.evidenceReference}</p><AcceptanceForm token={token} /></section>
      )}
    </PrivateShell>
  );
}

function PrivateShell({ children }: { children: React.ReactNode }) {
  return <main style={{ maxWidth: 900, margin: "0 auto", padding: "48px 24px", fontFamily: "var(--font-instrument), sans-serif", lineHeight: 1.5 }}>{children}</main>;
}
