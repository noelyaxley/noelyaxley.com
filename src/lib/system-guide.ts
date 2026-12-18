/**
 * "From an idea to a working project": the page at /work/idea-to-working-project
 * and its email sequence.
 *
 * Every factual sentence is copied or closely paraphrased from copy already on
 * the site, so nothing here is new proof:
 * - Turnz: `src/lib/case-studies.ts` (slug "turnz").
 * - UpScale.Build and AgeLab: `src/lib/case-studies.ts`.
 * - Surply: `src/app/work/surply/page.tsx`.
 * - The process, fee and review lines: `PROCESS` and the FAQ in
 *   `src/components/studio-home.tsx`, and the fee note on the service pages.
 * No number appears that is not already published. No image is used: the
 * Turnz and AgeLab proof screenshots are flagged stale (lead-magnet brief).
 */
import type { SequenceEmail } from "@/lib/lead-sequence/lead-sequence";

export const SYSTEM_GUIDE_PATH = "/work/idea-to-working-project";
export const SYSTEM_GUIDE_URL = `https://noelyaxley.com${SYSTEM_GUIDE_PATH}`;
/** utm_campaign stamped on enquiries from this page, so they are separable in HubSpot. */
export const SYSTEM_GUIDE_CAMPAIGN = "system-guide";
/** Sent with enquiries from this page; triggers email 1 and the follow-up capture whatever the UTM values are. */
export const SYSTEM_GUIDE_LEAD_MAGNET = "system-guide" as const;

export const SYSTEM_GUIDE_STEPS = [
  {
    id: "problem",
    label: "01 / The business problem",
    title: "Coordination spread across messages.",
    body: [
      "Turnz coordinates turnover cleaning for Sydney short-term rental hosts and independent cleaners. Coordinating access, linen, cleaning instructions and booking changes across messages takes time, especially for a host with more than one property.",
      "The cleaner needs the window between checkout and the next arrival, the access details and the checklist. The host needs to know the job was done.",
    ],
  },
  {
    id: "slice",
    label: "02 / The slice that proves it",
    title: "A calendar link in, a turnover job out.",
    body: [
      "Hosts already keep their bookings in Airbnb, Vrbo or Booking.com, so the product starts there. The host pastes a listing's iCal link into the property in Turnz.",
      "Each new booking with a checkout in the next six months creates a booking record and one scheduled turnover job on the checkout date. A booking already imported is not duplicated.",
    ],
  },
  {
    id: "decision",
    label: "03 / What a person still decides",
    title: "Who gets the clean.",
    body: [
      "The host checks the date, price and instructions, then offers the job to the property's cleaners or one named cleaner.",
      "Turnz has an automatic dispatch setting, but it is paused across the platform, so every job is offered by a person. Software prepares, a person approves.",
    ],
  },
] as const;

export const SYSTEM_GUIDE_SYSTEM = [
  {
    title: "Intake",
    body: "You name the useful result, who it helps and what proves it works. Noel reviews it, asks for missing detail and either proposes a fixed milestone, recommends a smaller existing-tool solution or says it is not a fit.",
  },
  {
    title: "Build loop",
    body: "I design, build and test the agreed result against the written criteria. Early demonstrations use synthetic or redacted inputs. On Turnz, calendar import, job execution, cleaner acceptance, availability and job conversations each have their own automated test suite.",
  },
  {
    title: "Review",
    body: "Before I build, we agree which results a person must check, how a mistake is corrected and what data the AI provider receives. Explicit acceptance comes before the final payment and handover.",
  },
] as const;

export const SYSTEM_GUIDE_FEE = {
  title: "What the fee pays for.",
  body: "The fee is for that system, already set up, applied to your problem: intake, build loop and review, run on one agreed result.",
  terms: "Fixed price, written scope, 50% to start and 50% on acceptance.",
} as const;

export const SYSTEM_GUIDE_NEXT_STEP =
  "Send the problem. Noel reviews it, asks for missing detail and either proposes a fixed milestone, recommends a smaller existing-tool solution or says it is not a fit.";

function safeInlineText(value: string) {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
}

/** Subject of email 1; the page title, so it adds no new copy. */
export const SYSTEM_GUIDE_EMAIL_SUBJECT = "From an idea to a working project";

/**
 * Email 1: the three-minute path, in plain text (the site's existing receipt
 * format). Sent once through Resend straight after an enquiry from this page
 * is stored (`src/lib/lead-sequence/system-guide.ts`), ticked box or not.
 */
export function buildSystemGuideEmailText(input: { name: string }) {
  const name = safeInlineText(input.name) || "there";
  return [
    `Hi ${name},`,
    "",
    "Here is the three-minute version of how a project gets built, using Turnz.",
    "",
    ...SYSTEM_GUIDE_STEPS.flatMap((step) => [
      step.label.toUpperCase(),
      step.title,
      ...step.body,
      "",
    ]),
    "04 / THE SYSTEM",
    ...SYSTEM_GUIDE_SYSTEM.map((part) => `${part.title}: ${part.body}`),
    "",
    SYSTEM_GUIDE_FEE.body,
    SYSTEM_GUIDE_FEE.terms,
    "",
    `The page, if you want it again: ${SYSTEM_GUIDE_URL}`,
    "",
    "You can reply to this email with the problem you want to test.",
    "",
    "Noel Yaxley",
    "AI Creative",
  ].join("\n");
}

export type { SequenceEmail };

/**
 * Emails 2 to 5. Sent by the daily cron at `/api/cron/lead-sequence` only to
 * contacts who ticked the consent box, and only once
 * `LEAD_SEQUENCE_SENDING_ENABLED` is "true" (off by default). Each uses one
 * further published project and one implementation decision. Day 19 asks the
 * reader to send their problem. `{{firstName}}` is filled at send time.
 */
export const SYSTEM_GUIDE_SEQUENCE: SequenceEmail[] = [
  {
    id: "upscale-build-one-database",
    dayOffset: 3,
    subject: "One database for the office and the site",
    link: "https://noelyaxley.com/work/upscale-build",
    body: `Hi {{firstName}},

UpScale.Build is project controls software for property developers and client-side project managers. The problem it answers: design, cost, programme and site activity kept in separate files and inboxes, so checking a claim or a variation is slow and the history is hard to find later.

The implementation decision: the web workspace and the native iOS app are built against the same database and the same permission model, so the office and the site work from the same data. The feasibility engine is written in both TypeScript and Swift, and a parity test suite checks the two against each other.

UpScale PM uses it as its working record, including on Stage One of the Granville Diggers Club redevelopment.

The case study: https://noelyaxley.com/work/upscale-build`,
  },
  {
    id: "agelab-state-the-limits",
    dayOffset: 7,
    subject: "A builder that states its own limits",
    link: "https://noelyaxley.com/work/agelab",
    body: `Hi {{firstName}},

AgeLab is a custom supplement formula builder inside a Shopify storefront. It is in development, and nothing is on sale.

The problem: let a shopper set ingredients and amounts within fixed format rules, instead of picking from a fixed range. Capsules and powder sachets follow different rules.

The implementation decision: keep them as two separate drafts and convert nothing between them, and make the status visible on every page. A separate review build runs with checkout, accounts and Shopify routes blocked, so nothing can be bought from it.

If your product needs a configurator or a builder with rules, the first step is to write those rules down, then design the page that makes them obvious.

The case study: https://noelyaxley.com/work/agelab`,
  },
  {
    id: "surply-record-before-enquiry",
    dayOffset: 12,
    subject: "Put the record before the enquiry",
    link: "https://noelyaxley.com/work/surply",
    body: `Hi {{firstName}},

Surply is a marketplace for surplus materials, designed and built for Imaginelle.

The problem: when a manufacturer over-orders, changes a formulation or finishes a production run, usable material can be left behind, and a simple listing is not enough for the next business to decide whether the lot is relevant.

The implementation decision: keep the material record close to the enquiry. What it is, how much is available, its condition and storage, the batch or lot reference, and which supporting documents are available, all before a buyer gets in touch.

The first step on any project is the same: define the real decision, then build the clearest useful path through it.

The case study: https://noelyaxley.com/work/surply`,
  },
  {
    id: "send-the-problem",
    dayOffset: 19,
    subject: "Send the problem you want to test",
    link: `${SYSTEM_GUIDE_URL}#brief`,
    body: `Hi {{firstName}},

The fee is for the system on the page: intake, build loop and review, already set up and applied to your problem. Fixed price, written scope, 50% to start and 50% on acceptance.

If there is a job in your business that people retype, chase or lose, send it. Name who it helps and what would prove it works. Noel reviews it, asks for missing detail and either proposes a fixed milestone, recommends a smaller existing-tool solution or says it is not a fit.

Send the problem: ${SYSTEM_GUIDE_URL}#brief`,
  },
];

export const SYSTEM_GUIDE_SEQUENCE_STATUS = "scheduled-sending-off-by-default" as const;
