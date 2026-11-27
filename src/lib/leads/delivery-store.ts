import type { Sql } from "postgres";

export type HubSpotDeliveryLead = {
  id: string;
  submissionId: string;
  origin: "start" | "homepage";
  name: string;
  email: string;
  projectNeed: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  createdAt: Date;
  attemptCount: number;
};

type RawDeliveryLead = {
  id: string;
  submission_id: string;
  origin: "start" | "homepage";
  name: string;
  email: string;
  project_need: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  created_at: Date;
  hubspot_attempt_count: number;
};

function toDeliveryLead(row: RawDeliveryLead): HubSpotDeliveryLead {
  return {
    id: row.id,
    submissionId: row.submission_id,
    origin: row.origin,
    name: row.name,
    email: row.email,
    projectNeed: row.project_need,
    utmSource: row.utm_source,
    utmMedium: row.utm_medium,
    utmCampaign: row.utm_campaign,
    createdAt: row.created_at,
    attemptCount: row.hubspot_attempt_count,
  };
}

export async function parkExpiredHubSpotLeases(sql: Sql, now: Date) {
  const rows = await sql`
    UPDATE ad_enquiries
    SET
      hubspot_delivery_state = 'reconciliation',
      hubspot_result_code = 'lease_expired_unknown',
      hubspot_next_attempt_at = NULL,
      hubspot_lease_id = NULL,
      hubspot_lease_expires_at = NULL
    WHERE hubspot_delivery_state = 'processing'
      AND hubspot_lease_expires_at <= ${now}
    RETURNING id
  `;
  return rows.length;
}

export async function claimHubSpotDelivery(
  sql: Sql,
  leaseId: string,
  now: Date,
): Promise<HubSpotDeliveryLead | null> {
  const leaseExpiresAt = new Date(now.getTime() + 2 * 60_000);
  const rows = await sql<RawDeliveryLead[]>`
    WITH candidate AS (
      SELECT id
      FROM ad_enquiries
      WHERE hubspot_delivery_state IN ('pending', 'retry')
        AND hubspot_next_attempt_at <= ${now}
      ORDER BY hubspot_next_attempt_at ASC, id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE ad_enquiries AS enquiry
    SET
      hubspot_delivery_state = 'processing',
      hubspot_attempt_count = enquiry.hubspot_attempt_count + 1,
      hubspot_last_attempt_at = ${now},
      hubspot_lease_id = ${leaseId}::uuid,
      hubspot_lease_expires_at = ${leaseExpiresAt},
      hubspot_result_code = NULL
    FROM candidate
    WHERE enquiry.id = candidate.id
    RETURNING
      enquiry.id,
      enquiry.submission_id,
      enquiry.origin,
      enquiry.name,
      enquiry.email,
      enquiry.project_need,
      enquiry.utm_source,
      enquiry.utm_medium,
      enquiry.utm_campaign,
      enquiry.created_at,
      enquiry.hubspot_attempt_count
  `;
  return rows[0] ? toDeliveryLead(rows[0]) : null;
}

type FinalizeOptions = {
  state: "delivered" | "retry" | "reconciliation" | "rejected";
  status: number | null;
  resultCode: string;
  nextAttemptAt?: Date;
  deliveredAt?: Date;
};

export async function finalizeHubSpotDelivery(
  sql: Sql,
  leadId: string,
  leaseId: string,
  options: FinalizeOptions,
) {
  const rows = await sql`
    UPDATE ad_enquiries
    SET
      hubspot_delivery_state = ${options.state},
      hubspot_response_status = ${options.status},
      hubspot_result_code = ${options.resultCode},
      hubspot_next_attempt_at = ${options.nextAttemptAt ?? null},
      hubspot_delivered_at = ${options.deliveredAt ?? null},
      hubspot_lease_id = NULL,
      hubspot_lease_expires_at = NULL
    WHERE id = ${leadId}
      AND hubspot_delivery_state = 'processing'
      AND hubspot_lease_id = ${leaseId}::uuid
    RETURNING id
  `;

  if (rows.length !== 1) {
    throw new Error("HubSpot delivery lease was lost before finalization");
  }
}
