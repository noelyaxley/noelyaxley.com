import {
  captureProperties,
  createHubSpotLeadClient,
  createNewsletterClient,
  shouldSubscribeToNewsletter,
  type ExistingLeadState,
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
  if (error instanceof Error && /^(HubSpot|Resend|beehiiv) [a-z -]+ \([a-z_0-9]+\)\.$/i.test(error.message)) return error.message;
  return "request-error";
}

/** "failed (<status>)" for a beehiiv error, without anything else from the message. */
export function newsletterFailure(error: unknown) {
  const code = safeErrorCode(error);
  return `failed (${code.match(/\(([a-z_0-9]+)\)\.$/i)?.[1] ?? code})`;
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
 * (whatever its UTM values), send email 1,
 * record the capture on the HubSpot contact and, when the box was ticked, sign
 * the person up for the beehiiv newsletter. All best effort; this never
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

    // Only someone who ticked the box (and has not unsubscribed from this
    // brand) is signed up. Never throws; logs the outcome, never the address.
    const signUpForNewsletter = async (existing: ExistingLeadState | null) => {
      if (!shouldSubscribeToNewsletter({ consent: lead.marketingConsent, existing })) return;
      const newsletter = createNewsletterClient(env, fetcher);
      if (!newsletter) {
        log({ event: "newsletter", outcome: "skipped-not-configured" });
        return;
      }
      try {
        const outcome = await newsletter.subscribe({
          email: lead.email,
          site: LEAD_SITE,
          magnet: SYSTEM_GUIDE_MAGNET,
          brand: LEAD_BRAND,
          referringSite: LEAD_SITE_ORIGIN,
        });
        log({ event: "newsletter", outcome });
      } catch (error) {
        log({ event: "newsletter", outcome: newsletterFailure(error) });
      }
    };

    const recordInHubSpot = async () => {
      const token = env.HUBSPOT_ACCESS_TOKEN?.trim();
      if (!token) {
        if (!loggedMissingToken) {
          loggedMissingToken = true;
          log({ event: "capture-skipped", reason: "hubspot-token-not-configured" });
        }
        // Without HubSpot there is no stored state to check; the ticked box
        // on this form is the consent.
        await signUpForNewsletter(null);
        return;
      }
      let existing: ExistingLeadState | null;
      try {
        const hubspot = createHubSpotLeadClient(token, fetcher);
        const found = await hubspot.findByEmail(lead.email, LEAD_SITE);
        existing = found ? { status: found.status, sites: found.sites } : null;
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
        // The contact's state for this brand is unknown, so no sign-up.
        log({ event: "capture-failed", error: safeErrorCode(error) });
        return;
      }
      await signUpForNewsletter(existing);
    };

    await Promise.allSettled([sendEmailOne(), recordInHubSpot()]);
  };
}
