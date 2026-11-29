import { randomUUID } from "node:crypto";
import type { Sql } from "postgres";
import { getLeadsDb } from "@/lib/leads/db";
import {
  claimBriefReceiptDelivery,
  finalizeBriefReceiptDelivery,
  parkExpiredBriefReceiptLeases,
} from "@/lib/leads/receipt-delivery-store";
import {
  getBriefReceiptConfig,
  submitBriefReceipt,
  type BriefReceiptConfig,
} from "@/lib/leads/receipt";

export type BriefReceiptDrainSummary = {
  status: "disabled" | "completed";
  claimed: number;
  delivered: number;
  retry: number;
  reconciliation: number;
  rejected: number;
  expiredLeases: number;
};

type DeliveryDependencies = {
  sql?: Sql;
  config?: BriefReceiptConfig | null;
  now?: () => Date;
  createLeaseId?: () => string;
  submit?: typeof submitBriefReceipt;
  limit?: number;
};

function disabledSummary(): BriefReceiptDrainSummary {
  return {
    status: "disabled",
    claimed: 0,
    delivered: 0,
    retry: 0,
    reconciliation: 0,
    rejected: 0,
    expiredLeases: 0,
  };
}

export async function drainBriefReceiptDeliveries(
  dependencies: DeliveryDependencies = {},
): Promise<BriefReceiptDrainSummary> {
  const config = dependencies.config === undefined
    ? getBriefReceiptConfig()
    : dependencies.config;
  if (!config) return disabledSummary();

  const sql = dependencies.sql ?? getLeadsDb();
  const now = dependencies.now ?? (() => new Date());
  const submit = dependencies.submit ?? submitBriefReceipt;
  const createLeaseId = dependencies.createLeaseId ?? randomUUID;
  const limit = Math.min(20, Math.max(1, dependencies.limit ?? 10));
  const summary: BriefReceiptDrainSummary = {
    ...disabledSummary(),
    status: "completed",
  };

  const expired = await parkExpiredBriefReceiptLeases(sql, now());
  summary.expiredLeases = expired.expiredLeases;
  summary.retry += expired.retry;
  summary.reconciliation += expired.reconciliation;

  while (summary.claimed < limit) {
    const leaseId = createLeaseId();
    const receipt = await claimBriefReceiptDelivery(sql, leaseId, now(), config.fromEmail);
    if (!receipt) break;
    summary.claimed += 1;

    const result = await submit(receipt, config);
    const finishedAt = now();
    if (result.kind === "delivered") {
      await finalizeBriefReceiptDelivery(sql, receipt.id, leaseId, finishedAt, {
        state: "delivered",
        status: result.status,
        resultCode: "accepted",
        providerMessageId: result.providerMessageId,
        deliveredAt: finishedAt,
      });
      summary.delivered += 1;
      continue;
    }

    if (result.kind === "rejected") {
      await finalizeBriefReceiptDelivery(sql, receipt.id, leaseId, finishedAt, {
        state: "rejected",
        status: result.status,
        resultCode: result.resultCode,
      });
      summary.rejected += 1;
      continue;
    }

    if (result.kind === "reconciliation") {
      await finalizeBriefReceiptDelivery(sql, receipt.id, leaseId, finishedAt, {
        state: "reconciliation",
        status: result.status,
        resultCode: result.resultCode,
      });
      summary.reconciliation += 1;
      continue;
    }

    const retryAfterMs = result.kind === "retry"
      ? result.retryAfterMs
      : Math.min(60 * 60_000, 30_000 * 2 ** Math.min(receipt.attemptCount - 1, 7));
    const nextAttemptAt = new Date(finishedAt.getTime() + retryAfterMs);
    const idempotencyDeadline = new Date(receipt.firstAttemptAt.getTime() + 23 * 60 * 60_000);
    if (receipt.attemptCount < 8 && nextAttemptAt <= idempotencyDeadline) {
      await finalizeBriefReceiptDelivery(sql, receipt.id, leaseId, finishedAt, {
        state: "retry",
        status: result.status,
        resultCode: result.resultCode,
        nextAttemptAt,
      });
      summary.retry += 1;
    } else {
      await finalizeBriefReceiptDelivery(sql, receipt.id, leaseId, finishedAt, {
        state: result.kind === "unknown" ? "reconciliation" : "rejected",
        status: result.status,
        resultCode: result.kind === "unknown"
          ? "idempotency_window_expired"
          : "retry_exhausted",
      });
      if (result.kind === "unknown") summary.reconciliation += 1;
      else summary.rejected += 1;
    }
  }

  return summary;
}
