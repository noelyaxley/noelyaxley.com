import { randomUUID } from "node:crypto";
import type { Sql } from "postgres";
import {
  claimHubSpotDelivery,
  finalizeHubSpotDelivery,
  parkExpiredHubSpotLeases,
} from "@/lib/leads/delivery-store";
import { getLeadsDb } from "@/lib/leads/db";
import {
  getHubSpotConfig,
  submitHubSpotForm,
  type HubSpotConfig,
  type HubSpotSubmissionResult,
} from "@/lib/leads/hubspot";

export type HubSpotDrainSummary = {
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
  config?: HubSpotConfig | null;
  now?: () => Date;
  createLeaseId?: () => string;
  submit?: typeof submitHubSpotForm;
  limit?: number;
};

function disabledSummary(): HubSpotDrainSummary {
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

export async function drainHubSpotDeliveries(
  dependencies: DeliveryDependencies = {},
): Promise<HubSpotDrainSummary> {
  const config = dependencies.config === undefined
    ? getHubSpotConfig()
    : dependencies.config;
  if (!config) return disabledSummary();

  const sql = dependencies.sql ?? getLeadsDb();
  const now = dependencies.now ?? (() => new Date());
  const submit = dependencies.submit ?? submitHubSpotForm;
  const createLeaseId = dependencies.createLeaseId ?? randomUUID;
  const limit = Math.min(20, Math.max(1, dependencies.limit ?? 10));
  const summary: HubSpotDrainSummary = {
    ...disabledSummary(),
    status: "completed",
  };

  summary.expiredLeases = await parkExpiredHubSpotLeases(sql, now());

  while (summary.claimed < limit) {
    const leaseId = createLeaseId();
    const lead = await claimHubSpotDelivery(sql, leaseId, now());
    if (!lead) break;
    summary.claimed += 1;

    let result: HubSpotSubmissionResult;
    try {
      result = await submit(lead, config);
    } catch {
      result = { kind: "unknown", status: null };
    }

    const finishedAt = now();
    if (result.kind === "delivered") {
      await finalizeHubSpotDelivery(sql, lead.id, leaseId, {
        state: "delivered",
        status: result.status,
        resultCode: "accepted",
        deliveredAt: finishedAt,
      });
      summary.delivered += 1;
    } else if (result.kind === "retry") {
      await finalizeHubSpotDelivery(sql, lead.id, leaseId, {
        state: "retry",
        status: result.status,
        resultCode: "transient_rejection",
        nextAttemptAt: new Date(finishedAt.getTime() + result.retryAfterMs),
      });
      summary.retry += 1;
    } else if (result.kind === "rejected") {
      await finalizeHubSpotDelivery(sql, lead.id, leaseId, {
        state: "rejected",
        status: result.status,
        resultCode: "permanent_rejection",
      });
      summary.rejected += 1;
    } else {
      await finalizeHubSpotDelivery(sql, lead.id, leaseId, {
        state: "reconciliation",
        status: result.status,
        resultCode: "unknown_provider_outcome",
      });
      summary.reconciliation += 1;
    }
  }

  return summary;
}
