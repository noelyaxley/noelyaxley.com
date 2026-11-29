import type { Sql } from "postgres";

export type BriefReceiptDelivery = {
  id: string;
  submissionId: string;
  toEmail: string;
  replyToEmail: string;
  fromEmail: string;
  subject: string;
  textBody: string;
  idempotencyKey: string;
  attemptCount: number;
  firstAttemptAt: Date;
};

type RawBriefReceiptDelivery = {
  id: string;
  submission_id: string;
  to_email: string;
  reply_to_email: string;
  from_email: string;
  subject: string;
  text_body: string;
  idempotency_key: string;
  attempt_count: number;
  first_attempt_at: Date;
};

function toBriefReceiptDelivery(row: RawBriefReceiptDelivery): BriefReceiptDelivery {
  return {
    id: row.id,
    submissionId: row.submission_id,
    toEmail: row.to_email,
    replyToEmail: row.reply_to_email,
    fromEmail: row.from_email,
    subject: row.subject,
    textBody: row.text_body,
    idempotencyKey: row.idempotency_key,
    attemptCount: row.attempt_count,
    firstAttemptAt: row.first_attempt_at,
  };
}

export async function parkExpiredBriefReceiptLeases(sql: Sql, now: Date) {
  const retryCutoff = new Date(now.getTime() - 23 * 60 * 60_000);
  const rows = await sql<{
    previous_state: "processing" | "retry";
    delivery_state: "retry" | "reconciliation";
  }[]>`
    WITH stale AS (
      SELECT id, delivery_state AS previous_state
      FROM brief_receipt_outbox
      WHERE (
          delivery_state = 'processing'
          AND lease_expires_at <= ${now}
        ) OR (
          delivery_state = 'retry'
          AND first_attempt_at <= ${retryCutoff}
        )
      FOR UPDATE SKIP LOCKED
    )
    UPDATE brief_receipt_outbox AS receipt
    SET
      delivery_state = CASE
        WHEN stale.previous_state = 'processing'
          AND receipt.first_attempt_at > ${retryCutoff} THEN 'retry'
        ELSE 'reconciliation'
      END,
      result_code = CASE
        WHEN stale.previous_state = 'retry' THEN 'idempotency_window_expired'
        WHEN receipt.first_attempt_at > ${retryCutoff} THEN 'lease_expired_idempotent_retry'
        ELSE 'lease_expired_unknown'
      END,
      next_attempt_at = CASE
        WHEN stale.previous_state = 'processing'
          AND receipt.first_attempt_at > ${retryCutoff} THEN ${now}
        ELSE NULL
      END,
      lease_id = NULL,
      lease_expires_at = NULL,
      updated_at = ${now}
    FROM stale
    WHERE receipt.id = stale.id
    RETURNING stale.previous_state, receipt.delivery_state
  `;

  return {
    expiredLeases: rows.filter((row) => row.previous_state === "processing").length,
    retry: rows.filter((row) => row.delivery_state === "retry").length,
    reconciliation: rows.filter((row) => row.delivery_state === "reconciliation").length,
  };
}

export async function claimBriefReceiptDelivery(
  sql: Sql,
  leaseId: string,
  now: Date,
  fromEmail: string,
): Promise<BriefReceiptDelivery | null> {
  const leaseExpiresAt = new Date(now.getTime() + 2 * 60_000);
  const retryCutoff = new Date(now.getTime() - 23 * 60 * 60_000);
  const rows = await sql<RawBriefReceiptDelivery[]>`
    WITH candidate AS (
      SELECT id
      FROM brief_receipt_outbox
      WHERE delivery_state IN ('pending', 'retry')
        AND next_attempt_at <= ${now}
        AND (delivery_state = 'pending' OR first_attempt_at > ${retryCutoff})
      ORDER BY next_attempt_at ASC, id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE brief_receipt_outbox AS receipt
    SET
      delivery_state = 'processing',
      attempt_count = receipt.attempt_count + 1,
      first_attempt_at = COALESCE(receipt.first_attempt_at, ${now}),
      from_email = COALESCE(receipt.from_email, ${fromEmail}),
      last_attempt_at = ${now},
      lease_id = ${leaseId}::uuid,
      lease_expires_at = ${leaseExpiresAt},
      result_code = NULL,
      updated_at = ${now}
    FROM candidate
    WHERE receipt.id = candidate.id
    RETURNING
      receipt.id,
      receipt.submission_id,
      receipt.to_email,
      receipt.reply_to_email,
      receipt.from_email,
      receipt.subject,
      receipt.text_body,
      receipt.idempotency_key,
      receipt.attempt_count,
      receipt.first_attempt_at
  `;
  return rows[0] ? toBriefReceiptDelivery(rows[0]) : null;
}

type FinalizeOptions = {
  state: "delivered" | "retry" | "reconciliation" | "rejected";
  status: number | null;
  resultCode: string;
  providerMessageId?: string | null;
  nextAttemptAt?: Date;
  deliveredAt?: Date;
};

export async function finalizeBriefReceiptDelivery(
  sql: Sql,
  receiptId: string,
  leaseId: string,
  now: Date,
  options: FinalizeOptions,
) {
  const rows = await sql`
    UPDATE brief_receipt_outbox
    SET
      delivery_state = ${options.state},
      response_status = ${options.status},
      result_code = ${options.resultCode},
      provider_message_id = ${options.providerMessageId ?? null},
      next_attempt_at = ${options.nextAttemptAt ?? null},
      delivered_at = ${options.deliveredAt ?? null},
      lease_id = NULL,
      lease_expires_at = NULL,
      updated_at = ${now}
    WHERE id = ${receiptId}
      AND delivery_state = 'processing'
      AND lease_id = ${leaseId}::uuid
    RETURNING id
  `;

  if (rows.length !== 1) {
    throw new Error("Brief receipt delivery lease was lost before finalization");
  }
}
