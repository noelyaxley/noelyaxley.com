import {
  captureProperties,
  createHubSpotLeadClient,
  type LeadSite,
} from "@/lib/lead-sequence/lead-sequence";
import {
  getBriefReceiptConfig,
  submitBriefReceipt,
  type BriefReceiptConfig,
} from "@/lib/leads/receipt";
import { BRAND_NAME, CONTACT_EMAIL, SITE_URL } from "@/lib/site";
import {
  SYSTEM_GUIDE_EMAIL_SUBJECT,
  SYSTEM_GUIDE_LEAD_MAGNET,
  SYSTEM_GUIDE_PATH,
  SYSTEM_GUIDE_SEQUENCE,
  buildSystemGuideEmailText,
} from "@/lib/system-guide";

/**
 * Site settings for the shared lead-sequence module. The copy lives in
 * `src/lib/system-guide.ts`; this file only wires it to Resend and HubSpot.
 */
export const LEAD_SITE: LeadSite = "noelyaxley";
export const LEAD_BRAND = BRAND_NAME;
export const LEAD_SITE_ORIGIN = SITE_URL;
export const SYSTEM_GUIDE_MAGNET = SYSTEM_GUIDE_LEAD_MAGNET;
/** Footer line in every follow-up email. */
export const LEAD_CONTACT_LINE = `${BRAND_NAME}, ${CONTACT_EMAIL}`;
/** Completes "You're receiving this because ..." in the follow-up footer. */
export const SYSTEM_GUIDE_REASON = `you sent an enquiry from noelyaxley.com${SYSTEM_GUIDE_PATH}`;

type Env = Record<string, string | undefined>;
type Log = (entry: Record<string, unknown>) => void;

const defaultLog: Log = (entry) => console.log(JSON.stringify({ scope: "lead-sequence", site: LEAD_SITE, ...entry }));

/** Keeps provider status codes in logs and drops anything else (a network error can echo a URL with an email in it). */
export function safeErrorCode(error: unknown) {
  if (error instanceof Error && /^(HubSpot|Resend) [a-z ]+ \([a-z_0-9]+\)\.$/i.test(error.message)) return error.message;
  return "request-error";
}

/**
 * Sends one plain-text email through Resend with the brief receipt worker's
 * client (`submitBriefReceipt`), so the from address, reply-to and timeout
 * match the receipt. Throws unless Resend accepted the message.
 */
export async function sendLeadEmail(
  message: { to: string; subject: string; text: string; idempotencyKey: string },
  config: BriefReceiptConfig,
  fetcher: typeof fetch = fetch,
) {
  const result = await submitBriefReceipt(
    {
      id: message.idempotencyKey,
      submissionId: message.idempotencyKey,
      toEmail: message.to,
      replyToEmail: CONTACT_EMAIL,
      fromEmail: config.fromEmail,
      subject: message.subject,
      textBody: message.text,
      idempotencyKey: message.idempotencyKey,
      attemptCount: 1,
      firstAttemptAt: new Date(),
    },
    config,
    fetcher,
  );
  if (result.kind !== "delivered" && result.kind !== "reconciliation") {
    throw new Error(`Resend send ${result.kind} (${result.resultCode}).`);
  }
}

export type StoredLeadForSequence = {
  submissionId: string;
  name: string;
  email: string;
  leadMagnet?: typeof SYSTEM_GUIDE_LEAD_MAGNET;
  marketingConsent: boolean;
};

/**
 * After an enquiry is stored: only when it carries leadMagnet "system-guide"
 * (whatever its UTM values), send email 1 and
 * record the capture on the HubSpot contact. Both are best effort; this never
 * throws and logs no personal data.
 */
export function createSystemGuideCapture(dependencies: { env?: Env; fetch?: typeof fetch; log?: Log } = {}) {
  let loggedMissingToken = false;
  return async function captureSystemGuideLead(lead: StoredLeadForSequence) {
    if (lead.leadMagnet !== SYSTEM_GUIDE_LEAD_MAGNET) return;
    const env = dependencies.env ?? process.env;
    const fetcher = dependencies.fetch ?? fetch;
    const log = dependencies.log ?? defaultLog;

    const sendEmailOne = async () => {
      const config = getBriefReceiptConfig(env);
      if (!config) {
        log({ event: "email-1-skipped", reason: "resend-not-configured" });
        return;
      }
      try {
        await sendLeadEmail(
          {
            to: lead.email,
            subject: SYSTEM_GUIDE_EMAIL_SUBJECT,
            text: buildSystemGuideEmailText({ name: lead.name }),
            idempotencyKey: `system-guide-email-1/${lead.submissionId}`,
          },
          config,
          fetcher,
        );
      } catch (error) {
        log({ event: "email-1-failed", error: safeErrorCode(error) });
      }
    };

    const recordInHubSpot = async () => {
      const token = env.HUBSPOT_ACCESS_TOKEN?.trim();
      if (!token) {
        if (!loggedMissingToken) {
          loggedMissingToken = true;
          log({ event: "capture-skipped", reason: "hubspot-token-not-configured" });
        }
        return;
      }
      try {
        const hubspot = createHubSpotLeadClient(token, fetcher);
        const existing = await hubspot.findByEmail(lead.email, LEAD_SITE);
        await hubspot.upsertByEmail(
          lead.email,
          captureProperties({
            site: LEAD_SITE,
            magnet: SYSTEM_GUIDE_MAGNET,
            brand: LEAD_BRAND,
            consent: lead.marketingConsent,
            sequence: SYSTEM_GUIDE_SEQUENCE,
            existing,
          }),
        );
      } catch (error) {
        log({ event: "capture-failed", error: safeErrorCode(error) });
      }
    };

    await Promise.allSettled([sendEmailOne(), recordInHubSpot()]);
  };
}
