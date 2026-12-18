import {
  createHubSpotLeadClient,
  isAuthorisedCron,
  renderSequenceEmail,
  runLeadSequence,
  unsubscribeUrl,
} from "@/lib/lead-sequence/lead-sequence";
import {
  LEAD_BRAND,
  LEAD_CONTACT_LINE,
  LEAD_SITE,
  LEAD_SITE_ORIGIN,
  SYSTEM_GUIDE_REASON,
  safeErrorCode,
  sendLeadEmail,
} from "@/lib/lead-sequence/system-guide";
import { getBriefReceiptConfig } from "@/lib/leads/receipt";
import { SYSTEM_GUIDE_SEQUENCE } from "@/lib/system-guide";

type Env = Record<string, string | undefined>;

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Daily follow-up run (GET /api/cron/lead-sequence). Without
 * LEAD_SEQUENCE_SENDING_ENABLED="true" it is a dry run: it counts who is due
 * and writes and sends nothing.
 */
export async function handleLeadSequenceCron(
  request: Request,
  dependencies: { env?: Env; fetch?: typeof fetch; now?: Date; log?: (entry: Record<string, unknown>) => void } = {},
) {
  const env = dependencies.env ?? process.env;
  if (!isAuthorisedCron(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const token = env.HUBSPOT_ACCESS_TOKEN?.trim();
  const secret = env.LEAD_SEQUENCE_SECRET;
  const enabled = env.LEAD_SEQUENCE_SENDING_ENABLED === "true";
  const resend = getBriefReceiptConfig(env);
  // Sending without Resend would advance each contact's step and lose the email.
  if (!token || !secret || secret.length < 32 || (enabled && !resend)) {
    return json({ configured: false }, 503);
  }

  const fetcher = dependencies.fetch ?? fetch;
  try {
    const result = await runLeadSequence({
      site: LEAD_SITE,
      sequence: SYSTEM_GUIDE_SEQUENCE,
      hubspot: createHubSpotLeadClient(token, fetcher),
      enabled,
      now: dependencies.now,
      log: dependencies.log,
      render: (email, contact) =>
        renderSequenceEmail(email, {
          firstName: contact.firstName,
          brand: LEAD_BRAND,
          reason: SYSTEM_GUIDE_REASON,
          contactLine: LEAD_CONTACT_LINE,
          unsubscribe: unsubscribeUrl(LEAD_SITE_ORIGIN, contact.id, LEAD_SITE, secret),
        }),
      send: async (message) => {
        if (!resend) throw new Error("Resend send skipped (not_configured).");
        await sendLeadEmail(
          {
            to: message.to,
            subject: message.subject,
            text: message.text,
            idempotencyKey: `lead-sequence-v1/${LEAD_SITE}/${message.contactId}/${message.emailId}`,
          },
          resend,
          fetcher,
        );
      },
    });
    return json(result);
  } catch (error) {
    console.error(JSON.stringify({ scope: "lead-sequence", site: LEAD_SITE, event: "run-failed", error: safeErrorCode(error) }));
    return json({ status: "failed" }, 500);
  }
}
