/**
 * The consent checkbox label, safe to import from a client component.
 *
 * It must equal `consentWording(BRAND_NAME)` from `./lead-sequence`, which is
 * the wording stored on the HubSpot contact. That module uses node:crypto, so
 * it cannot be bundled for the browser; `tests/lead-sequence/capture.test.ts`
 * fails if the two drift apart.
 */
export const LEAD_CONSENT_LABEL =
  "Send me follow-up emails and occasional newsletters from AI Creative by Noel Yaxley. I can unsubscribe at any time.";
