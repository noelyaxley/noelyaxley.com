import postgres, { type Sql } from "postgres";
import type { AccountingJobPayloadV1, ClaimedAccountingJob, XeroAccountingJobStore } from "./accounting";
import { createInvitationToken, hashToken } from "./tokens";
import type { AgreementView, IssueAgreement } from "./types";

type Row = Record<string, unknown>;
const asNumber = (value: unknown) => Number(value);
const isoDate = (value: Date | string) => new Date(value).toISOString().slice(0, 10);

export class BillingStore {
  constructor(private readonly sql: Sql) {}

  async enforceRateLimit(scope: string, subject: string, limit: number, windowSeconds: number): Promise<void> {
    const [row] = await this.sql<Row[]>`
      INSERT INTO billing_rate_limits (scope, subject, window_started_at, request_count)
      VALUES (${scope}, ${subject}, now(), 1)
      ON CONFLICT (scope, subject) DO UPDATE SET
        window_started_at=CASE WHEN billing_rate_limits.window_started_at <= now()-(${windowSeconds} * interval '1 second') THEN now() ELSE billing_rate_limits.window_started_at END,
        request_count=CASE WHEN billing_rate_limits.window_started_at <= now()-(${windowSeconds} * interval '1 second') THEN 1 ELSE billing_rate_limits.request_count+1 END
      RETURNING request_count
    `;
    if (asNumber(row.request_count) > limit) throw new Error("Too many private billing requests; try again later");
  }

  async issueAgreement(input: IssueAgreement): Promise<{ agreementId: string; paymentUrlToken: string }> {
    const paymentUrlToken = createInvitationToken();
    const depositMinor = Math.floor(input.totalMinor / 2);
    return this.sql.begin(async (tx) => {
      const [agreement] = await tx<Row[]>`
        INSERT INTO agreements (
          agreement_number, version, kind, status, seller_config_version, seller_snapshot,
          client_legal_name, client_email, signed_document_hash, signed_document_reference,
          accepted_at, accepted_by, currency, tax_basis, total_minor, weekly_amount_minor, xero_line_amount_minor,
          service_week_anchor_at, accounting_snapshot, terms_url, privacy_url, support_email
        ) VALUES (
          ${input.agreementNumber}, ${input.version}, ${input.kind}, 'ACCEPTED', ${input.sellerConfigVersion},
          ${tx.json(input.seller as never)}, ${input.clientLegalName}, ${input.clientEmail.toLowerCase()},
          ${input.signedDocumentHash}, ${input.signedDocumentReference}, ${input.acceptedAt}, ${input.acceptedBy},
          ${input.currency}, ${input.taxBasis}, ${input.totalMinor},
          ${input.kind === "WEEKLY" ? input.weeklyAmountMinor : null}, ${input.kind === "WEEKLY" ? input.xeroLineAmountMinor : null},
          ${input.kind === "WEEKLY" ? input.serviceWeekAnchorAt : null}, ${tx.json(input.accounting as never)},
          ${input.termsUrl}, ${input.privacyUrl}, ${input.supportEmail}
        ) RETURNING id
      `;
      const agreementId = String(agreement.id);
      const obligationKind = input.kind === "FIXED_MILESTONE" ? "MILESTONE_DEPOSIT" : "WEEKLY_SUBSCRIPTION";
      const obligationCode = input.kind === "FIXED_MILESTONE" ? "M1_DEPOSIT" : "WEEKLY_SUBSCRIPTION";
      const amount = input.kind === "FIXED_MILESTONE" ? depositMinor : input.weeklyAmountMinor;
      const [obligation] = await tx<Row[]>`
        INSERT INTO payment_obligations (
          agreement_id, code, kind, description, amount_minor, state, due_at, xero_invoice_id, xero_invoice_number
        ) VALUES (
          ${agreementId}, ${obligationCode}, ${obligationKind}, ${input.description}, ${amount}, 'PAYABLE',
          ${input.kind === "WEEKLY" ? input.serviceWeekAnchorAt : input.acceptedAt},
          ${input.kind === "FIXED_MILESTONE" ? input.depositXeroInvoiceId : null},
          ${input.kind === "FIXED_MILESTONE" ? input.depositXeroInvoiceNumber : null}
        ) RETURNING id
      `;
      await tx`
        INSERT INTO private_invitations (agreement_id, obligation_id, purpose, token_hash, expires_at)
        VALUES (${agreementId}, ${String(obligation.id)}, 'PAYMENT', ${hashToken(paymentUrlToken)}, ${input.invitationExpiresAt})
      `;
      return { agreementId, paymentUrlToken };
    });
  }

  async markReadyForAcceptance(input: {
    agreementId: string; deliverableVersion: string; criteria: string[]; evidenceReference: string; expiresAt: string;
  }): Promise<{ acceptanceUrlToken: string }> {
    const acceptanceUrlToken = createInvitationToken();
    await this.sql.begin(async (tx) => {
      const updated = await tx`
        UPDATE agreements SET status='READY_FOR_ACCEPTANCE', ready_deliverable_version=${input.deliverableVersion},
          ready_criteria=${tx.json(input.criteria)}, ready_evidence_reference=${input.evidenceReference}, updated_at=now()
        WHERE id=${input.agreementId} AND kind='FIXED_MILESTONE' AND status IN ('ACCEPTED','AWAITING_CLIENT')
        RETURNING id
      `;
      if (updated.length !== 1) throw new Error("Agreement is not eligible for acceptance review");
      await tx`
        INSERT INTO private_invitations (agreement_id, purpose, token_hash, expires_at)
        VALUES (${input.agreementId}, 'ACCEPTANCE', ${hashToken(acceptanceUrlToken)}, ${input.expiresAt})
      `;
    });
    return { acceptanceUrlToken };
  }

  async getInvitation(token: string): Promise<Row | null> {
    const [row] = await this.sql<Row[]>`
      SELECT i.*, a.client_email, a.client_legal_name, a.status agreement_status
      FROM private_invitations i JOIN agreements a ON a.id=i.agreement_id
      WHERE i.token_hash=${hashToken(token)} AND i.revoked_at IS NULL AND i.expires_at > now()
    `;
    return row ?? null;
  }

  async authenticateInvitation(token: string, email: string): Promise<{ id: string; expiresAt: Date } | null> {
    const [row] = await this.sql<Row[]>`
      UPDATE private_invitations i SET authenticated_at=now()
      FROM agreements a
      WHERE i.agreement_id=a.id AND i.token_hash=${hashToken(token)} AND i.revoked_at IS NULL
        AND i.expires_at > now() AND lower(a.client_email)=lower(${email.trim()})
      RETURNING i.id, i.expires_at
    `;
    return row ? { id: String(row.id), expiresAt: new Date(String(row.expires_at)) } : null;
  }

  async getAgreementView(token: string, invitationId: string): Promise<AgreementView | null> {
    const [row] = await this.sql<Row[]>`
      SELECT i.id invitation_id, i.purpose, a.*, o.amount_minor obligation_amount, o.description payment_description, o.state obligation_state
      FROM private_invitations i JOIN agreements a ON a.id=i.agreement_id
      LEFT JOIN payment_obligations o ON o.id=i.obligation_id
      WHERE i.id=${invitationId} AND i.token_hash=${hashToken(token)} AND i.revoked_at IS NULL AND i.expires_at > now()
    `;
    if (!row) return null;
    return {
      id: String(row.id), agreementNumber: String(row.agreement_number), version: asNumber(row.version),
      kind: row.kind as AgreementView["kind"], status: String(row.status), seller: row.seller_snapshot as AgreementView["seller"],
      clientLegalName: String(row.client_legal_name), currency: String(row.currency), taxBasis: row.tax_basis as AgreementView["taxBasis"],
      amountMinor: asNumber(row.obligation_amount ?? row.total_minor), paymentDescription: row.payment_description ? String(row.payment_description) : undefined,
      paymentState: row.obligation_state ? String(row.obligation_state) : undefined,
      nextChargeAt: row.service_week_anchor_at ? new Date(String(row.service_week_anchor_at)).toISOString() : undefined,
      termsUrl: String(row.terms_url), privacyUrl: String(row.privacy_url), supportEmail: String(row.support_email),
      purpose: row.purpose as AgreementView["purpose"], deliverableVersion: row.ready_deliverable_version ? String(row.ready_deliverable_version) : undefined,
      acceptanceCriteria: row.ready_criteria as string[] | undefined, evidenceReference: row.ready_evidence_reference ? String(row.ready_evidence_reference) : undefined,
    };
  }

  async recordAcceptance(input: {
    token: string; invitationId: string; email: string; decision: "ACCEPTED" | "CHANGES_REQUIRED"; note?: string; expiresAt: string;
  }): Promise<{ paymentUrlToken?: string }> {
    const paymentUrlToken = input.decision === "ACCEPTED" ? createInvitationToken() : undefined;
    return this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        SELECT i.*, a.* FROM private_invitations i JOIN agreements a ON a.id=i.agreement_id
        WHERE i.id=${input.invitationId} AND i.token_hash=${hashToken(input.token)} AND i.purpose='ACCEPTANCE'
          AND i.revoked_at IS NULL AND i.expires_at > now() FOR UPDATE OF i, a
      `;
      if (!row || String(row.client_email).toLowerCase() !== input.email.toLowerCase()) throw new Error("Invitation is not authorised");
      if (!row.ready_deliverable_version || !row.ready_criteria || !row.ready_evidence_reference) throw new Error("Acceptance evidence is incomplete");
      await tx`
        INSERT INTO acceptance_events (agreement_id, deliverable_version, approver_email, decision, note, criteria_snapshot, evidence_reference)
        VALUES (${String(row.agreement_id)}, ${String(row.ready_deliverable_version)}, ${input.email.toLowerCase()}, ${input.decision},
          ${input.note ?? null}, ${tx.json(row.ready_criteria as never)}, ${String(row.ready_evidence_reference)})
        ON CONFLICT (agreement_id, deliverable_version, decision) DO NOTHING
      `;
      if (input.decision === "CHANGES_REQUIRED") {
        await tx`UPDATE agreements SET status='AWAITING_CLIENT', updated_at=now() WHERE id=${String(row.agreement_id)}`;
        await tx`UPDATE private_invitations SET revoked_at=now() WHERE id=${input.invitationId}`;
        return {};
      }
      const deposit = await tx<Row[]>`
        SELECT * FROM payment_obligations WHERE agreement_id=${String(row.agreement_id)} AND code='M1_DEPOSIT'
      `;
      if (!deposit[0] || deposit[0].state !== "PAID") throw new Error("Commencement payment is not confirmed paid");
      const completionAmount = asNumber(row.total_minor) - asNumber(deposit[0].amount_minor);
      const [obligation] = await tx<Row[]>`
        INSERT INTO payment_obligations (agreement_id, code, kind, description, amount_minor, state)
        VALUES (${String(row.agreement_id)}, 'M1_COMPLETION', 'MILESTONE_COMPLETION',
          ${`Completion payment for ${String(row.agreement_number)}`}, ${completionAmount}, 'LOCKED')
        ON CONFLICT (agreement_id, code) DO UPDATE SET updated_at=payment_obligations.updated_at
        RETURNING id
      `;
      await tx`UPDATE agreements SET status='COMPLETION_ACCEPTED', updated_at=now() WHERE id=${String(row.agreement_id)}`;
      await tx`UPDATE private_invitations SET revoked_at=now() WHERE id=${input.invitationId}`;
      await tx`
        INSERT INTO private_invitations (agreement_id, obligation_id, purpose, token_hash, expires_at)
        VALUES (${String(row.agreement_id)}, ${String(obligation.id)}, 'PAYMENT', ${hashToken(paymentUrlToken!)}, ${input.expiresAt})
        ON CONFLICT (token_hash) DO NOTHING
      `;
      return { paymentUrlToken };
    });
  }

  async attachXeroInvoice(input: { obligationId: string; xeroInvoiceId: string; xeroInvoiceNumber: string }): Promise<void> {
    const rows = await this.sql`
      UPDATE payment_obligations SET xero_invoice_id=${input.xeroInvoiceId}, xero_invoice_number=${input.xeroInvoiceNumber},
        state=CASE WHEN state='LOCKED' THEN 'PAYABLE' ELSE state END, updated_at=now()
      WHERE id=${input.obligationId} AND state IN ('LOCKED','PAYABLE') RETURNING id
    `;
    if (rows.length !== 1) throw new Error("Obligation is not available for Xero invoice attachment");
  }

  async attachXeroInvoiceByCode(input: { agreementId: string; obligationCode: string; xeroInvoiceId: string; xeroInvoiceNumber: string }): Promise<void> {
    const [row] = await this.sql<Row[]>`SELECT id FROM payment_obligations WHERE agreement_id=${input.agreementId} AND code=${input.obligationCode}`;
    if (!row) throw new Error("Payment obligation was not found");
    await this.attachXeroInvoice({ obligationId: String(row.id), xeroInvoiceId: input.xeroInvoiceId, xeroInvoiceNumber: input.xeroInvoiceNumber });
  }

  async reserveCheckout(invitationId: string): Promise<Row> {
    return this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        SELECT i.id invitation_id, i.expires_at invitation_expires_at, a.*, o.id obligation_id, o.code obligation_code,
          o.kind obligation_kind, o.description obligation_description, o.amount_minor, o.state obligation_state,
          o.version obligation_version, o.xero_invoice_id
        FROM private_invitations i JOIN agreements a ON a.id=i.agreement_id
        JOIN payment_obligations o ON o.id=i.obligation_id
        WHERE i.id=${invitationId} AND i.purpose='PAYMENT' AND i.revoked_at IS NULL AND i.expires_at > now()
        FOR UPDATE OF i, o
      `;
      if (!row) throw new Error("Payment invitation is invalid or expired");
      if (row.obligation_state === "PAID") throw new Error("This payment is already complete");
      if (!["PAYABLE", "CHECKOUT_OPEN", "PAYMENT_FAILED"].includes(String(row.obligation_state))) throw new Error("Payment is not available");
      if (row.kind === "FIXED_MILESTONE" && !row.xero_invoice_id) throw new Error("The authorised Xero invoice must exist before checkout");
      const [active] = await tx<Row[]>`
        SELECT * FROM checkout_sessions WHERE obligation_id=${String(row.obligation_id)} AND status IN ('CREATING','OPEN') ORDER BY attempt DESC LIMIT 1
      `;
      if (active) return { ...row, checkout_id: active.id, attempt: active.attempt, stripe_session_id: active.stripe_session_id, checkout_status: active.status };
      const [{ next_attempt }] = await tx<Row[]>`
        SELECT COALESCE(max(attempt),0)+1 next_attempt FROM checkout_sessions WHERE obligation_id=${String(row.obligation_id)}
      `;
      const mode = row.kind === "WEEKLY" ? "subscription" : "payment";
      const [created] = await tx<Row[]>`
        INSERT INTO checkout_sessions (obligation_id, attempt, mode, status)
        VALUES (${String(row.obligation_id)}, ${asNumber(next_attempt)}, ${mode}, 'CREATING') RETURNING id, attempt
      `;
      await tx`UPDATE payment_obligations SET state='CHECKOUT_OPEN', updated_at=now() WHERE id=${String(row.obligation_id)}`;
      return { ...row, checkout_id: created.id, attempt: created.attempt, stripe_session_id: null, checkout_status: "CREATING" };
    });
  }

  async completeCheckoutReservation(input: { checkoutId: string; stripeSessionId: string; expiresAt: Date }): Promise<void> {
    await this.sql`
      UPDATE checkout_sessions SET stripe_session_id=${input.stripeSessionId}, status='OPEN', expires_at=${input.expiresAt}, updated_at=now()
      WHERE id=${input.checkoutId} AND status IN ('CREATING','OPEN')
    `;
  }

  async prepareCheckoutRequest(input: { checkoutId: string; idempotencyKey: string; params: unknown; expiresAt: Date }): Promise<{ idempotencyKey: string; params: unknown }> {
    return this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`SELECT * FROM checkout_sessions WHERE id=${input.checkoutId} FOR UPDATE`;
      if (!row || !["CREATING", "OPEN"].includes(String(row.status))) throw new Error("Checkout attempt is not available");
      if (row.request_payload && row.idempotency_key) return { idempotencyKey: String(row.idempotency_key), params: row.request_payload };
      const [saved] = await tx<Row[]>`
        UPDATE checkout_sessions SET idempotency_key=${input.idempotencyKey}, request_payload=${tx.json(input.params as never)},
          expires_at=${input.expiresAt}, updated_at=now() WHERE id=${input.checkoutId}
        RETURNING idempotency_key, request_payload
      `;
      return { idempotencyKey: String(saved.idempotency_key), params: saved.request_payload };
    });
  }

  async failCheckoutReservation(checkoutId: string, error: string): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`UPDATE checkout_sessions SET status='FAILED', last_error=${error.slice(0, 500)}, updated_at=now() WHERE id=${checkoutId} RETURNING obligation_id`;
      if (row) await tx`UPDATE payment_obligations SET state='PAYABLE', updated_at=now() WHERE id=${String(row.obligation_id)} AND state='CHECKOUT_OPEN'`;
    });
  }

  async ingestWebhook(event: { id: string; type: string; objectId: string; payloadSha256: string; payload: unknown }): Promise<{ id: string; duplicate: boolean }> {
    const rows = await this.sql<Row[]>`
      INSERT INTO webhook_events (provider, provider_event_id, event_type, object_id, payload_sha256, payload, status)
      VALUES ('stripe', ${event.id}, ${event.type}, ${event.objectId}, ${event.payloadSha256}, ${this.sql.json(event.payload as never)}, 'RECEIVED')
      ON CONFLICT DO NOTHING RETURNING id
    `;
    if (rows[0]) return { id: String(rows[0].id), duplicate: false };
    const [existing] = await this.sql<Row[]>`SELECT id FROM webhook_events WHERE provider='stripe' AND provider_event_id=${event.id} LIMIT 1`;
    return { id: String(existing.id), duplicate: true };
  }

  async claimWebhook(leaseMs = 60_000): Promise<Row | null> {
    return this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        SELECT * FROM webhook_events
        WHERE (status IN ('RECEIVED','FAILED') AND next_attempt_at <= now()) OR (status='PROCESSING' AND lease_expires_at <= now())
        ORDER BY received_at FOR UPDATE SKIP LOCKED LIMIT 1
      `;
      if (!row) return null;
      const [claimed] = await tx<Row[]>`
        UPDATE webhook_events SET status='PROCESSING', attempts=attempts+1, lease_token=gen_random_uuid(),
          lease_expires_at=now()+(${leaseMs} * interval '1 millisecond') WHERE id=${String(row.id)} RETURNING *
      `;
      return claimed;
    });
  }

  async finishWebhook(id: string, leaseToken: string, status: "PROCESSED" | "IGNORED"): Promise<void> {
    const rows = await this.sql`
      UPDATE webhook_events SET status=${status}, payload=NULL, processed_at=now(), last_error=NULL, lease_token=NULL, lease_expires_at=NULL
      WHERE id=${id} AND status='PROCESSING' AND lease_token=${leaseToken} AND lease_expires_at > now() RETURNING id
    `;
    if (rows.length !== 1) throw new Error("Webhook lease is not held");
  }

  async failWebhook(id: string, leaseToken: string, error: string): Promise<void> {
    const rows = await this.sql`
      UPDATE webhook_events SET status='FAILED', last_error=${error.slice(0, 500)},
        next_attempt_at=now() + (LEAST(attempts, 8) * interval '30 seconds'), lease_token=NULL, lease_expires_at=NULL
      WHERE id=${id} AND status='PROCESSING' AND lease_token=${leaseToken} AND lease_expires_at > now() RETURNING id
    `;
    if (rows.length !== 1) throw new Error("Webhook lease is not held");
  }

  async applyPaidCheckout(input: {
    stripeSessionId: string; paymentIntentId: string; paidAt: Date; customerId?: string;
    amountTotal: number; currency: string; obligationId: string;
  }): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        SELECT cs.*, o.agreement_id, o.id obligation_id, o.amount_minor, o.xero_invoice_id, a.currency, a.accounting_snapshot
        FROM checkout_sessions cs JOIN payment_obligations o ON o.id=cs.obligation_id JOIN agreements a ON a.id=o.agreement_id
        WHERE cs.stripe_session_id=${input.stripeSessionId} FOR UPDATE OF cs, o
      `;
      if (!row) throw new Error("Checkout session is not mapped");
      if (row.mode !== "payment") return;
      if (String(row.obligation_id) !== input.obligationId || asNumber(row.amount_minor) !== input.amountTotal || String(row.currency) !== input.currency.toUpperCase()) {
        throw new Error("Stripe receipt did not match the server-side obligation amount, currency, or identifier");
      }
      await tx`
        UPDATE checkout_sessions SET status='COMPLETE', payment_status='paid', stripe_payment_intent_id=${input.paymentIntentId},
          stripe_customer_id=${input.customerId ?? null}, updated_at=now() WHERE id=${String(row.id)}
      `;
      await tx`
        UPDATE payment_obligations SET state='PAID', stripe_payment_intent_id=${input.paymentIntentId}, paid_at=${input.paidAt}, updated_at=now()
        WHERE id=${String(row.obligation_id)} AND state <> 'PAID'
      `;
      const accounting = row.accounting_snapshot as { xeroContactId: string; clearingAccountId: string };
      const payload = {
        version: 1, action: "APPLY_PAYMENT", agreementId: String(row.agreement_id), obligationId: String(row.obligation_id),
        currency: String(row.currency), amountMinor: asNumber(row.amount_minor), sourceProvider: "stripe", sourceObjectId: input.paymentIntentId,
        xeroInvoiceId: String(row.xero_invoice_id), xeroContactId: accounting.xeroContactId,
        stripePaymentIntentId: input.paymentIntentId,
        paidDate: isoDate(input.paidAt), clearingAccountId: accounting.clearingAccountId,
      } satisfies AccountingJobPayloadV1;
      await tx`
        INSERT INTO accounting_sync_jobs (source_type, source_id, source_provider, source_object_id, action, payload, dedupe_key)
        VALUES ('payment_obligation', ${String(row.obligation_id)}, 'stripe', ${input.paymentIntentId}, 'APPLY_PAYMENT',
          ${tx.json(payload)}, ${`APPLY_PAYMENT:${String(row.obligation_id)}:${input.paymentIntentId}`}) ON CONFLICT (dedupe_key) DO NOTHING
      `;
    });
  }

  async markCheckoutUnavailable(stripeSessionId: string, status: "EXPIRED" | "FAILED"): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        UPDATE checkout_sessions SET status=${status}, payment_status=CASE WHEN ${status}='FAILED' THEN 'unpaid' ELSE payment_status END, updated_at=now()
        WHERE stripe_session_id=${stripeSessionId} AND status <> 'COMPLETE' RETURNING obligation_id
      `;
      if (row) await tx`
        UPDATE payment_obligations SET state=CASE WHEN ${status}='FAILED' THEN 'PAYMENT_FAILED' ELSE 'PAYABLE' END, updated_at=now()
        WHERE id=${String(row.obligation_id)} AND state <> 'PAID'
      `;
    });
  }

  async markCheckoutProcessing(stripeSessionId: string, paymentStatus: string): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        UPDATE checkout_sessions SET status='COMPLETE', payment_status=${paymentStatus}, updated_at=now()
        WHERE stripe_session_id=${stripeSessionId} AND status <> 'EXPIRED' RETURNING obligation_id
      `;
      if (row) await tx`UPDATE payment_obligations SET state='PROCESSING', updated_at=now() WHERE id=${String(row.obligation_id)} AND state <> 'PAID'`;
    });
  }

  async updateSubscriptionState(stripeSubscriptionId: string, status: string, cancelAtPeriodEnd: boolean): Promise<void> {
    await this.sql`
      UPDATE subscriptions SET status=${status}, cancel_at_period_end=${cancelAtPeriodEnd}, updated_at=now()
      WHERE stripe_subscription_id=${stripeSubscriptionId}
    `;
  }

  async getCheckoutStatus(stripeSessionId: string): Promise<{ status: string; paymentState: string } | null> {
    const [row] = await this.sql<Row[]>`
      SELECT cs.status, o.state payment_state FROM checkout_sessions cs
      JOIN payment_obligations o ON o.id=cs.obligation_id WHERE cs.stripe_session_id=${stripeSessionId}
    `;
    return row ? { status: String(row.status), paymentState: String(row.payment_state) } : null;
  }

  async upsertSubscriptionFromCheckout(input: { stripeSessionId: string; stripeSubscriptionId: string; stripeCustomerId?: string; status: string; anchor: Date }): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        SELECT cs.*, o.agreement_id FROM checkout_sessions cs JOIN payment_obligations o ON o.id=cs.obligation_id
        WHERE cs.stripe_session_id=${input.stripeSessionId} FOR UPDATE OF cs
      `;
      if (!row) throw new Error("Subscription checkout session is not mapped");
      await tx`UPDATE checkout_sessions SET status='COMPLETE', stripe_subscription_id=${input.stripeSubscriptionId}, stripe_customer_id=${input.stripeCustomerId ?? null}, updated_at=now() WHERE id=${String(row.id)}`;
      await tx`
        INSERT INTO subscriptions (agreement_id, obligation_id, stripe_subscription_id, stripe_customer_id, status, billing_cycle_anchor)
        VALUES (${String(row.agreement_id)}, ${String(row.obligation_id)}, ${input.stripeSubscriptionId}, ${input.stripeCustomerId ?? null}, ${input.status}, ${input.anchor})
        ON CONFLICT (stripe_subscription_id) DO UPDATE SET status=excluded.status, stripe_customer_id=excluded.stripe_customer_id, updated_at=now()
      `;
    });
  }

  async upsertSubscriptionPeriod(input: {
    stripeSubscriptionId: string; stripeInvoiceId: string; stripePaymentIntentId?: string; periodStart: Date; periodEnd: Date;
    amountMinor: number; currency: string; state: "FINALIZED" | "PAID" | "PAYMENT_FAILED"; paidAt?: Date;
  }): Promise<void> {
    await this.sql.begin(async (tx) => {
      const [context] = await tx<Row[]>`
        SELECT s.id subscription_id, s.agreement_id, s.obligation_id, a.accounting_snapshot, a.tax_basis, a.agreement_number,
          a.xero_line_amount_minor, o.description, o.amount_minor expected_amount_minor, a.currency
        FROM subscriptions s JOIN agreements a ON a.id=s.agreement_id
        JOIN payment_obligations o ON o.id=s.obligation_id WHERE s.stripe_subscription_id=${input.stripeSubscriptionId}
      `;
      if (!context) throw new Error("Stripe subscription is not mapped");
      const durationMs = input.periodEnd.getTime() - input.periodStart.getTime();
      if (asNumber(context.expected_amount_minor) !== input.amountMinor || String(context.currency) !== input.currency || durationMs < 6.5 * 86_400_000 || durationMs > 7.5 * 86_400_000) {
        throw new Error("Stripe invoice did not match the agreed weekly amount, currency, or service period");
      }
      const [period] = await tx<Row[]>`
        INSERT INTO subscription_periods (subscription_id, stripe_invoice_id, stripe_payment_intent_id, period_start, period_end, amount_minor, currency, state, paid_at)
        VALUES (${String(context.subscription_id)}, ${input.stripeInvoiceId}, ${input.stripePaymentIntentId ?? null}, ${input.periodStart}, ${input.periodEnd},
          ${input.amountMinor}, ${input.currency}, ${input.state}, ${input.paidAt ?? null})
        ON CONFLICT (stripe_invoice_id) DO UPDATE SET
          stripe_payment_intent_id=COALESCE(excluded.stripe_payment_intent_id, subscription_periods.stripe_payment_intent_id),
          state=CASE WHEN subscription_periods.state='PAID' THEN 'PAID' ELSE excluded.state END,
          paid_at=COALESCE(excluded.paid_at, subscription_periods.paid_at), updated_at=now()
        RETURNING *
      `;
      const accounting = context.accounting_snapshot as {
        xeroContactId: string; clearingAccountId: string; salesAccountCode: string; taxType?: string;
        lineAmountTypes: "INCLUSIVE" | "EXCLUSIVE" | "NO_TAX"; dueDays: number;
      };
      const invoiceDate = isoDate(input.periodStart);
      const dueDateObj = new Date(input.periodStart); dueDateObj.setUTCDate(dueDateObj.getUTCDate() + accounting.dueDays);
      const ensurePayload: AccountingJobPayloadV1 = {
        version: 1, action: "ENSURE_INVOICE", agreementId: String(context.agreement_id), obligationId: String(context.obligation_id),
        subscriptionPeriodId: String(period.id), currency: input.currency, amountMinor: input.amountMinor,
        sourceProvider: "stripe", sourceObjectId: input.stripeInvoiceId, xeroContactId: accounting.xeroContactId,
        invoiceDate, dueDate: isoDate(dueDateObj), lineAmountTypes: accounting.lineAmountTypes,
        lineItems: [{ description: `${String(context.description)} (${invoiceDate})`, quantity: 1, unitAmountMinor: asNumber(context.xero_line_amount_minor),
          accountCode: accounting.salesAccountCode, ...(accounting.taxType ? { taxType: accounting.taxType } : {}) }],
      };
      const [ensureJob] = await tx<Row[]>`
        INSERT INTO accounting_sync_jobs (source_type, source_id, source_provider, source_object_id, action, payload, dedupe_key)
        VALUES ('subscription_period', ${String(period.id)}, 'stripe', ${input.stripeInvoiceId}, 'ENSURE_INVOICE', ${tx.json(ensurePayload as never)}, ${`ENSURE_INVOICE:${input.stripeInvoiceId}`})
        ON CONFLICT (dedupe_key) DO UPDATE SET dedupe_key=excluded.dedupe_key RETURNING id
      `;
      if (input.state === "PAID") {
        const applyPayload: AccountingJobPayloadV1 = {
          version: 1, action: "APPLY_PAYMENT", agreementId: String(context.agreement_id), obligationId: String(context.obligation_id),
          subscriptionPeriodId: String(period.id), currency: input.currency, amountMinor: input.amountMinor,
          sourceProvider: "stripe", sourceObjectId: input.stripeInvoiceId, stripeInvoiceId: input.stripeInvoiceId,
          xeroContactId: accounting.xeroContactId,
          ...(input.stripePaymentIntentId ? { stripePaymentIntentId: input.stripePaymentIntentId } : {}),
          paidDate: isoDate(input.paidAt ?? new Date()), clearingAccountId: accounting.clearingAccountId,
        };
        await tx`
          INSERT INTO accounting_sync_jobs (source_type, source_id, source_provider, source_object_id, action, payload, dedupe_key, depends_on_job_id)
          VALUES ('subscription_period', ${String(period.id)}, 'stripe', ${input.stripeInvoiceId}, 'APPLY_PAYMENT', ${tx.json(applyPayload as never)},
            ${`APPLY_PAYMENT:${input.stripeInvoiceId}`}, ${String(ensureJob.id)}) ON CONFLICT (dedupe_key) DO NOTHING
        `;
        await tx`UPDATE payment_obligations SET state='PAID', paid_at=COALESCE(paid_at,${input.paidAt ?? new Date()}), updated_at=now() WHERE id=${String(context.obligation_id)}`;
        await tx`UPDATE agreements SET status='ACTIVE', updated_at=now() WHERE id=${String(context.agreement_id)} AND kind='WEEKLY'`;
      }
    });
  }

  createXeroAccountingJobStore(): XeroAccountingJobStore {
    const sql = this.sql;
    const assertOne = (rows: readonly unknown[]) => {
      if (rows.length !== 1) throw new Error("Accounting job lease is not held");
    };
    return {
      async claimNext({ leaseOwner, leaseMs }) {
        return sql.begin(async (tx) => {
          const [row] = await tx<Row[]>`
            SELECT j.*, d.result dependency_result FROM accounting_sync_jobs j
            LEFT JOIN accounting_sync_jobs d ON d.id=j.depends_on_job_id
            WHERE ((j.state IN ('PENDING','RETRY') AND j.next_attempt_at <= now()) OR (j.state='LEASED' AND j.lease_expires_at <= now()))
              AND (j.depends_on_job_id IS NULL OR d.state='SUCCEEDED')
            ORDER BY j.next_attempt_at, j.created_at FOR UPDATE OF j SKIP LOCKED LIMIT 1
          `;
          if (!row) return null;
          const payload = { ...(row.payload as object) } as AccountingJobPayloadV1;
          if (payload.action === "APPLY_PAYMENT" && !payload.xeroInvoiceId && row.dependency_result) {
            const result = row.dependency_result as { xeroInvoiceId?: string };
            if (result.xeroInvoiceId) payload.xeroInvoiceId = result.xeroInvoiceId;
          }
          if (payload.action === "APPLY_PAYMENT" && !payload.xeroContactId) {
            const [agreement] = await tx<Row[]>`
              SELECT accounting_snapshot->>'xeroContactId' xero_contact_id
              FROM agreements WHERE id::text=${payload.agreementId}
            `;
            if (agreement?.xero_contact_id) payload.xeroContactId = String(agreement.xero_contact_id);
          }
          const [claimed] = await tx<Row[]>`
            UPDATE accounting_sync_jobs SET state='LEASED', lease_owner=${leaseOwner}, lease_expires_at=now()+(${leaseMs} * interval '1 millisecond'),
              attempts=attempts+1, payload=${tx.json(payload as never)}, updated_at=now() WHERE id=${String(row.id)} RETURNING attempts
          `;
          return { id: String(row.id), action: payload.action, payload, attempts: asNumber(claimed.attempts), dedupeKey: String(row.dedupe_key) } satisfies ClaimedAccountingJob;
        });
      },
      async recordPartialResult({ jobId, leaseOwner, result }) {
        const rows = await sql`
          UPDATE accounting_sync_jobs SET result=COALESCE(result,'{}'::jsonb) || ${sql.json(result as never)}, updated_at=now()
          WHERE id=${jobId} AND state='LEASED' AND lease_owner=${leaseOwner} AND lease_expires_at > now() RETURNING id
        `;
        assertOne(rows);
      },
      async markSucceeded({ jobId, leaseOwner, result }) {
        await sql.begin(async (tx) => {
          const rows = await tx<Row[]>`
            UPDATE accounting_sync_jobs SET state='SUCCEEDED', result=COALESCE(result,'{}'::jsonb) || ${tx.json(result as never)},
              completed_at=now(), lease_owner=NULL, lease_expires_at=NULL, last_error_code=NULL, last_error_text=NULL, updated_at=now()
            WHERE id=${jobId} AND state='LEASED' AND lease_owner=${leaseOwner} AND lease_expires_at > now()
            RETURNING source_type, source_id, action
          `;
          assertOne(rows);
          const job = rows[0];
          if (job?.source_type === "subscription_period") {
            const ids = result as { xeroInvoiceId?: string; xeroPaymentId?: string };
            await tx`UPDATE subscription_periods SET xero_invoice_id=COALESCE(${ids.xeroInvoiceId ?? null},xero_invoice_id), xero_payment_id=COALESCE(${ids.xeroPaymentId ?? null},xero_payment_id), updated_at=now() WHERE id=${String(job.source_id)}`;
          }
        });
      },
      async markRetry({ jobId, leaseOwner, errorCode, errorText, nextAttemptAt }) {
        const rows = await sql`
          UPDATE accounting_sync_jobs SET state='RETRY', last_error_code=${errorCode}, last_error_text=${errorText.slice(0,500)},
            next_attempt_at=${nextAttemptAt}, lease_owner=NULL, lease_expires_at=NULL, updated_at=now()
          WHERE id=${jobId} AND state='LEASED' AND lease_owner=${leaseOwner} AND lease_expires_at > now() RETURNING id
        `;
        assertOne(rows);
      },
      async markDeadLetter({ jobId, leaseOwner, errorCode, errorText }) {
        const rows = await sql`
          UPDATE accounting_sync_jobs SET state='DEAD_LETTER', last_error_code=${errorCode}, last_error_text=${errorText.slice(0,500)},
            completed_at=now(), lease_owner=NULL, lease_expires_at=NULL, updated_at=now()
          WHERE id=${jobId} AND state='LEASED' AND lease_owner=${leaseOwner} AND lease_expires_at > now() RETURNING id
        `;
        assertOne(rows);
      },
      async markReconciliationRequired({ jobId, leaseOwner, errorCode, errorText }) {
        const rows = await sql`
          UPDATE accounting_sync_jobs SET state='RECONCILIATION_REQUIRED', last_error_code=${errorCode}, last_error_text=${errorText.slice(0,500)},
            completed_at=now(), lease_owner=NULL, lease_expires_at=NULL, updated_at=now()
          WHERE id=${jobId} AND state='LEASED' AND lease_owner=${leaseOwner} AND lease_expires_at > now() RETURNING id
        `;
        assertOne(rows);
      },
    };
  }
}

export async function createXeroAccountingJobStore(input: {
  databaseUrl: string;
  environment?: "demo" | "production";
  expectedIdentity?: { stripeAccountId: string; xeroOrganisationId: string; xeroClearingAccountId: string };
}): Promise<XeroAccountingJobStore> {
  const environment = input.environment ?? "demo";
  const sql = postgres(input.databaseUrl, { max: 4, idle_timeout: 20, connect_timeout: 10 });
  if (environment === "production") {
    let rows: Row[];
    try {
      rows = await sql<Row[]>`
        SELECT environment, stripe_account_id, xero_organisation_id::text, xero_clearing_account_id::text
        FROM billing_runtime_identity WHERE singleton=true
      `;
    } catch {
      await sql.end();
      throw new Error("Production billing database identity marker is unavailable");
    }
    const marker = rows[0];
    const expected = input.expectedIdentity;
    if (rows.length !== 1 || !expected || marker.environment !== "production" ||
      marker.stripe_account_id !== expected.stripeAccountId ||
      marker.xero_organisation_id !== expected.xeroOrganisationId ||
      marker.xero_clearing_account_id !== expected.xeroClearingAccountId) {
      await sql.end();
      throw new Error("Production billing database identity marker does not match the approved provider identities");
    }
  }
  return { ...new BillingStore(sql).createXeroAccountingJobStore(), close: () => sql.end() };
}
