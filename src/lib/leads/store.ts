import type { Sql } from "postgres";
import { getLeadsDb } from "@/lib/leads/db";
import type { LeadSubmission } from "@/lib/leads/schema";

export type StoreLeadResult = "created" | "duplicate";

export async function storeLead(
  lead: Omit<LeadSubmission, "company">,
  sql: Sql = getLeadsDb(),
): Promise<StoreLeadResult> {
  const inserted = await sql`
    INSERT INTO ad_enquiries (
      submission_id,
      origin,
      name,
      email,
      project_need,
      utm_source,
      utm_medium,
      utm_campaign
    ) VALUES (
      ${lead.submissionId}::uuid,
      ${lead.origin},
      ${lead.name},
      ${lead.email},
      ${lead.projectNeed},
      ${lead.utmSource ?? null},
      ${lead.utmMedium ?? null},
      ${lead.utmCampaign ?? null}
    )
    ON CONFLICT (submission_id) DO NOTHING
    RETURNING id
  `;

  return inserted.length > 0 ? "created" : "duplicate";
}
