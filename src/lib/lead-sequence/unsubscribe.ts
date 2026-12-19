import {
  createHubSpotLeadClient,
  createNewsletterClient,
  type HubSpotLeadClient,
  unsubscribeProperties,
  verifyUnsubscribeToken,
} from "@/lib/lead-sequence/lead-sequence";
import { LEAD_BRAND, LEAD_SITE, newsletterFailure, safeErrorCode } from "@/lib/lead-sequence/system-guide";
import { CONTACT_EMAIL } from "@/lib/site";

type Env = Record<string, string | undefined>;
type Dependencies = { env?: Env; fetch?: typeof fetch };

const PATH = "/api/lead-sequence/unsubscribe";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function page(status: number, title: string, body: string) {
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${escapeHtml(title)} | ${escapeHtml(LEAD_BRAND)}</title></head><body style="margin:0;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;font-size:16px;line-height:1.5"><main style="max-width:520px;margin:0 auto"><h1 style="font-size:24px;line-height:1.25">${escapeHtml(title)}</h1>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function invalidLink() {
  return page(
    400,
    "This link is not valid",
    `<p>The unsubscribe link is incomplete or has been changed. To unsubscribe, email ${escapeHtml(CONTACT_EMAIL)}.</p>`,
  );
}

function verified(request: Request, env: Env) {
  const url = new URL(request.url);
  const contactId = url.searchParams.get("c") ?? "";
  const token = url.searchParams.get("t") ?? "";
  const secret = env.LEAD_SEQUENCE_SECRET ?? "";
  return verifyUnsubscribeToken(contactId, LEAD_SITE, token, secret) ? { contactId, token } : null;
}

/** GET shows a confirmation button only, so a link scanner opening the URL cannot unsubscribe anyone. */
export function handleUnsubscribeGet(request: Request, dependencies: Dependencies = {}) {
  const link = verified(request, dependencies.env ?? process.env);
  if (!link) return invalidLink();
  const action = `${PATH}?c=${encodeURIComponent(link.contactId)}&t=${encodeURIComponent(link.token)}`;
  const label = `Unsubscribe from ${LEAD_BRAND} emails`;
  return page(
    200,
    "Unsubscribe",
    `<p>Press the button to stop follow-up emails from ${escapeHtml(LEAD_BRAND)}.</p><form method="post" action="${escapeHtml(action)}"><button type="submit" style="font:inherit;padding:10px 16px;border:1px solid #1a1a1a;border-radius:8px;background:#fff;cursor:pointer">${escapeHtml(label)}</button></form>`,
  );
}

export async function handleUnsubscribePost(request: Request, dependencies: Dependencies = {}) {
  const env = dependencies.env ?? process.env;
  const link = verified(request, env);
  if (!link) return invalidLink();
  const failed = () =>
    page(
      503,
      "Something went wrong",
      `<p>Your unsubscribe could not be saved right now. Please try again, or email ${escapeHtml(CONTACT_EMAIL)}.</p>`,
    );
  const token = env.HUBSPOT_ACCESS_TOKEN?.trim();
  if (!token) return failed();
  const fetcher = dependencies.fetch ?? fetch;
  const hubspot = createHubSpotLeadClient(token, fetcher);
  try {
    await hubspot.update(link.contactId, unsubscribeProperties(LEAD_SITE));
  } catch (error) {
    console.error(JSON.stringify({ scope: "lead-sequence", site: LEAD_SITE, event: "unsubscribe-failed", error: safeErrorCode(error) }));
    return failed();
  }
  await unsubscribeFromNewsletter(hubspot, link.contactId, env, fetcher);
  return page(
    200,
    "You're unsubscribed",
    `<p>You're unsubscribed from ${escapeHtml(LEAD_BRAND)} follow-up emails and the ${escapeHtml(LEAD_BRAND)} newsletter.</p>`,
  );
}

/** Best effort after HubSpot is updated: never throws; logs the outcome, never the address. */
async function unsubscribeFromNewsletter(hubspot: HubSpotLeadClient, contactId: string, env: Env, fetcher: typeof fetch) {
  const log = (outcome: string) =>
    console.log(JSON.stringify({ scope: "lead-sequence", site: LEAD_SITE, event: "newsletter-unsubscribe", outcome }));
  const newsletter = createNewsletterClient(env, fetcher);
  if (!newsletter) return log("skipped-not-configured");
  try {
    const email = await hubspot.getEmail(contactId);
    if (!email) return log("skipped-no-email");
    log(await newsletter.unsubscribe(email));
  } catch (error) {
    log(newsletterFailure(error));
  }
}
