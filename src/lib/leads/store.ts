import type { Sql } from "postgres";
import { getLeadsDb } from "@/lib/leads/db";
import {
  BRIEF_RECEIPT_SUBJECT,
  buildBriefReceiptText,
} from "@/lib/leads/receipt-content";
import type { LeadSubmission } from "@/lib/leads/schema";
import { CONTACT_EMAIL } from "@/lib/site";

export type StoreLeadResult = "created" | "duplicate";

export async function storeLead(
  lead: Omit<LeadSubmission, "company">,
  sql: Sql = getLeadsDb(),
): Promise<StoreLeadResult> {
  const receiptText = buildBriefReceiptText({
    name: lead.name,
    projectNeed: lead.projectNeed,
    submissionId: lead.submissionId,
  });
  const receiptIdempotencyKey = `brief-receipt-v1/${lead.submissionId}`;

  const inserted = await sql`
    WITH inserted_enquiry AS (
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
      RETURNING id, submission_id, email
    ), queued_receipt AS (
      INSERT INTO brief_receipt_outbox (
        enquiry_id,
        submission_id,
        to_email,
        reply_to_email,
        subject,
        text_body,
        idempotency_key
      )
      SELECT
        id,
        submission_id,
        email,
        ${CONTACT_EMAIL},
        ${BRIEF_RECEIPT_SUBJECT},
        ${receiptText},
        ${receiptIdempotencyKey}
      FROM inserted_enquiry
      WHERE ${lead.origin} = 'homepage'
      RETURNING id
    )
    SELECT id FROM inserted_enquiry
  `;

  return inserted.length > 0 ? "created" : "duplicate";
}
