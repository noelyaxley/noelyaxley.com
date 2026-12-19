# AI CREATIVE by Noel Yaxley

The production source for noelyaxley.com is the main branch of this repository. The linked Vercel project builds from this branch.

## Development

Use Node.js 22 or later and run `npm ci`, then `npm run dev`. Open http://127.0.0.1:4183. The homepage is at `/` and the enquiry landing page is at `/start`. Run `npm test`, `npm run lint` and `npm run build` to verify a change.

Enquiry processing, private billing and accounting use server-side environment variables. Local testing uses an isolated database. Store live credentials in the production project settings.

Homepage brief receipts use Resend and require `RESEND_API_KEY` plus a Resend-verified `BRIEF_RECEIPT_FROM_EMAIL` (production: `AI Creative by Noel Yaxley <briefs@noelyaxley.com>`). The receipt worker sends a plain-text copy only to the validated email stored with a homepage brief, with replies directed to the site's public contact email. `/start` advertising enquiries do not queue a receipt.

## Lead-magnet follow-ups

The `/work/idea-to-working-project` form posts to `/api/leads` with `utm_campaign=system-guide` and an unticked consent checkbox. After the enquiry is stored, the site sends email 1 through Resend (the brief receipt sender) and records the capture on the HubSpot contact. The checkbox value goes to HubSpot only; it is not stored in Postgres. The copy for email 1 and the follow-ups (days 3, 7, 12 and 19) lives in `src/lib/system-guide.ts`. The shared module in `src/lib/lead-sequence/lead-sequence.ts` is a verbatim copy of the canonical file in the SEO workspace; change it there, not here.

When the box is ticked, the site also signs the person up for the newsletter in beehiiv, after the HubSpot capture is saved (or straight away when `HUBSPOT_ACCESS_TOKEN` is not set). An unticked box never signs anyone up and never changes an unsubscribe. A ticked box is fresh consent: a contact who unsubscribed from this brand earlier is re-enrolled in HubSpot and reactivated in beehiiv, and if HubSpot cannot read the contact, a ticked box still records consent and starts the sequence (an unticked one records only the capture). It needs `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID` (the publication's `pub_...` id), plus the optional `BEEHIIV_NEWSLETTER_LIST_IDS` (comma-separated) when several brands share one publication. Without them the sign-up is skipped and logged; the enquiry, email 1 and the HubSpot capture are unaffected. Consent is kept per brand in HubSpot (`lm_noelyaxley_*` properties), so unsubscribing here never changes another brand's consent, follow-ups or newsletter.

`GET /api/cron/lead-sequence` runs daily and sends the follow-ups that are due to contacts who ticked the box. It is a dry run that writes and sends nothing unless `LEAD_SEQUENCE_SENDING_ENABLED=true`. It needs `CRON_SECRET`, `HUBSPOT_ACCESS_TOKEN` (a HubSpot private-app token with contact read and write scopes) and `LEAD_SEQUENCE_SECRET` (32 characters or more, signs the unsubscribe links), plus the Resend variables above when sending is on. Follow-up emails link to `/api/lead-sequence/unsubscribe`, which asks the reader to press a button before it unsubscribes them from this brand's follow-ups and, when the beehiiv variables are set, from its newsletter.
