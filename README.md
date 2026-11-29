# AI CREATIVE by Noel Yaxley

The production source for noelyaxley.com is the main branch of this repository. The linked Vercel project builds from this branch.

## Development

Use Node.js 22 or later and run `npm ci`, then `npm run dev`. Open http://127.0.0.1:4183. The homepage is at `/` and the enquiry landing page is at `/start`. Run `npm test`, `npm run lint` and `npm run build` to verify a change.

Enquiry processing, private billing and accounting use server-side environment variables. Local testing uses an isolated database. Store live credentials in the production project settings.

Homepage brief receipts use Resend and require `RESEND_API_KEY` plus a Resend-verified `BRIEF_RECEIPT_FROM_EMAIL` (production: `AI Creative by Noel Yaxley <briefs@noelyaxley.com>`). The receipt worker sends a plain-text copy only to the validated email stored with a homepage brief, with replies directed to the site's public contact email. `/start` advertising enquiries do not queue a receipt.
