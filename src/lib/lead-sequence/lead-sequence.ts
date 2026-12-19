/**
 * Lead-magnet capture, follow-up sequences and newsletter sign-up.
 * HubSpot is the lead database; beehiiv holds the newsletter audience.
 *
 * CANONICAL COPY (schema v2, 19 December 2026). Each site carries a copy of
 * this file; keep them identical except for the import style. No
 * dependencies: HubSpot and beehiiv REST through fetch, HMAC through
 * node:crypto.
 *
 * Contact properties (portal 442619623, group "lead_magnets"). Consent and
 * capture data are kept PER BRAND so one brand's opt-in or unsubscribe never
 * changes another's:
 *   lead_site            the brand of the most recent capture (single select)
 *   lead_sites           every brand the contact came through (checkboxes)
 *   lm_<site>_magnet, lm_<site>_captured_at
 *   lm_<site>_consent (granted|withdrawn), lm_<site>_consent_at,
 *   lm_<site>_consent_wording
 *   lm_seq_<site>_status (active|complete|unsubscribed|no_consent),
 *   lm_seq_<site>_step (index of the next follow-up), lm_seq_<site>_next_at
 * <site> is one of CONSENT_SITES (Yaxley Studio does not ask for marketing
 * consent, so it has no lm_ properties).
 *
 * Rules this module enforces:
 * - Only a contact who ticked the consent box is put on a sequence or sent to
 *   the newsletter.
 * - A ticked box is fresh consent: a contact who unsubscribed from a brand and
 *   later ticks the box again is re-enrolled on that brand's sequence and has
 *   that brand's consent re-granted. A capture without a tick never changes an
 *   unsubscribe. Other brands are untouched.
 * - The runner sends nothing unless `enabled` is true. Disabled, it only counts
 *   who is due and writes nothing.
 * - At most once: a contact's step is advanced in HubSpot before its email is
 *   sent. A failed or uncertain send is logged and not retried.
 * - beehiiv sign-ups happen only on a tick, and reactivate someone who had
 *   unsubscribed there (the tick is their fresh consent).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type LeadSite = "upscalepm" | "yaxleystudio" | "upscale_build" | "noelyaxley" | "morphpm" | "surply";

/** Brands whose forms ask for marketing consent and so have lm_ properties. */
export const CONSENT_SITES = ["upscalepm", "upscale_build", "noelyaxley", "morphpm", "surply"] as const;
export type ConsentSite = (typeof CONSENT_SITES)[number];

export type SequenceEmail = {
  id: string;
  /** Days after capture. */
  dayOffset: number;
  subject: string;
  /** Plain text with `{{firstName}}`; the unsubscribe footer is added at send time. */
  body: string;
  link: string;
};

export const CONSENT_VERSION = "lm-consent-v1-2026-12-18";

/** The sentence beside the consent checkbox. Stored verbatim on the contact. */
export function consentWording(brand: string): string {
  return `Send me follow-up emails and occasional newsletters from ${brand}. I can unsubscribe at any time.`;
}

const DAY = 24 * 60 * 60 * 1000;

const seqProp = (site: LeadSite, field: "status" | "step" | "next_at") => `lm_seq_${site}_${field}`;

/** Per-brand capture and consent property names. */
export const siteProp = (site: LeadSite, field: "magnet" | "captured_at" | "consent" | "consent_at" | "consent_wording") =>
  `lm_${site}_${field}`;

export type ExistingLeadState = {
  /** This brand's sequence status. */
  status?: string | null;
  /** lead_sites as stored: semicolon-separated brand values. */
  sites?: string | null;
};

/** lead_sites after adding `site`, keeping what was there. */
export function mergeLeadSites(stored: string | null | undefined, site: LeadSite): string {
  const sites = new Set((stored ?? "").split(";").map((value) => value.trim()).filter(Boolean));
  sites.add(site);
  return [...sites].sort().join(";");
}

/**
 * HubSpot properties to write when someone requests a lead magnet. Pass the
 * contact's current state for this brand (or null for a new contact). A ticked
 * box is fresh consent, so it re-enrols someone who unsubscribed earlier;
 * without a tick, an unsubscribe is never overwritten.
 */
export function captureProperties(input: {
  site: LeadSite;
  magnet: string;
  brand: string;
  consent: boolean;
  /** Sequence to start; omit when this magnet has no follow-up sequence. */
  sequence?: readonly SequenceEmail[];
  existing?: ExistingLeadState | null;
  now?: Date;
}): Record<string, string> {
  const now = input.now ?? new Date();
  const props: Record<string, string> = {
    lead_site: input.site,
    lead_sites: mergeLeadSites(input.existing?.sites, input.site),
    [siteProp(input.site, "magnet")]: input.magnet,
    [siteProp(input.site, "captured_at")]: String(now.getTime()),
  };
  const unsubscribed = input.existing?.status === "unsubscribed";
  if (input.consent) {
    props[siteProp(input.site, "consent")] = "granted";
    props[siteProp(input.site, "consent_at")] = String(now.getTime());
    props[siteProp(input.site, "consent_wording")] = `${consentWording(input.brand)} [${CONSENT_VERSION}]`;
    props.hs_legal_basis = "Freely given consent from contact";
  }
  if (input.sequence && input.sequence.length > 0) {
    if (input.consent) {
      props[seqProp(input.site, "status")] = "active";
      props[seqProp(input.site, "step")] = "0";
      props[seqProp(input.site, "next_at")] = String(now.getTime() + input.sequence[0].dayOffset * DAY);
    } else if (!unsubscribed && input.existing?.status !== "active") {
      props[seqProp(input.site, "status")] = "no_consent";
    }
  }
  return props;
}

/**
 * True when this capture should add the person to the brand's newsletter: only
 * when they ticked the box. A tick after an earlier unsubscribe resubscribes them.
 */
export function shouldSubscribeToNewsletter(input: { consent: boolean; existing?: ExistingLeadState | null }): boolean {
  return input.consent;
}

/* ------------------------------------------------------------------ */
/* Unsubscribe tokens                                                  */
/* ------------------------------------------------------------------ */

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(`lead-sequence-unsubscribe.v1:${payload}`).digest("base64url");
}

export function unsubscribeToken(contactId: string, site: LeadSite, secret: string): string {
  if (secret.length < 32) throw new Error("Lead sequence secret is not configured safely.");
  return sign(`${site}:${contactId}`, secret);
}

export function verifyUnsubscribeToken(contactId: string, site: LeadSite, token: string, secret: string): boolean {
  if (secret.length < 32 || !/^[0-9]{1,20}$/.test(contactId) || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return false;
  const expected = Buffer.from(sign(`${site}:${contactId}`, secret));
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function unsubscribeUrl(origin: string, contactId: string, site: LeadSite, secret: string): string {
  const url = new URL("/api/lead-sequence/unsubscribe", origin);
  url.searchParams.set("c", contactId);
  url.searchParams.set("t", unsubscribeToken(contactId, site, secret));
  return url.toString();
}

/** Properties that stop every future follow-up from this brand and withdraw its consent. Other brands are untouched. */
export function unsubscribeProperties(site: LeadSite, now: Date = new Date()): Record<string, string> {
  return {
    [seqProp(site, "status")]: "unsubscribed",
    [siteProp(site, "consent")]: "withdrawn",
    [siteProp(site, "consent_at")]: String(now.getTime()),
  };
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function cleanName(value: string | null | undefined) {
  return (value ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 80);
}

export function renderSequenceEmail(
  email: SequenceEmail,
  input: { firstName?: string | null; brand: string; reason: string; contactLine: string; unsubscribe: string },
): { subject: string; text: string; html: string } {
  const name = cleanName(input.firstName);
  const body = email.body.replaceAll("Hi {{firstName}},", name ? `Hi ${name},` : "Hello,").replaceAll("{{firstName}}", name || "there");
  const footer = [
    `You're receiving this because ${input.reason} and ticked the box to get follow-up emails from ${input.brand}.`,
    input.contactLine,
    `Unsubscribe: ${input.unsubscribe}`,
  ];
  const text = `${body}\n\n--\n${footer.join("\n")}`;
  const linkify = (line: string) =>
    escapeHtml(line).replace(/https:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`);
  const paragraphs = body.split(/\n{2,}/).map((block) =>
    block.split("\n").every((line) => line.startsWith("- "))
      ? `<ul>${block.split("\n").map((line) => `<li>${linkify(line.slice(2))}</li>`).join("")}</ul>`
      : `<p>${block.split("\n").map(linkify).join("<br>")}</p>`,
  );
  const html = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;font-size:16px;line-height:1.5"><div style="max-width:600px;margin:0 auto">${paragraphs.join("")}<hr style="border:0;border-top:1px solid #ddd;margin:28px 0 12px"><p style="font-size:12px;color:#666">${escapeHtml(footer[0])}<br>${escapeHtml(footer[1])}<br><a href="${escapeHtml(input.unsubscribe)}" style="color:#666">Unsubscribe</a></p></div></body></html>`;
  return { subject: email.subject, text, html };
}

/* ------------------------------------------------------------------ */
/* HubSpot                                                             */
/* ------------------------------------------------------------------ */

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type HubSpotLeadClient = {
  /** The contact's state for this brand, or null when there is no contact. */
  findByEmail(email: string, site: LeadSite): Promise<{ id: string; status: string | null; sites: string | null } | null>;
  /** The contact's email address, or null when the contact does not exist. */
  getEmail(id: string): Promise<string | null>;
  upsertByEmail(email: string, properties: Record<string, string>): Promise<string>;
  searchDue(site: LeadSite, now: Date, limit: number, extraProperties?: readonly string[]): Promise<DueContact[]>;
  update(id: string, properties: Record<string, string>): Promise<void>;
};

export type DueContact = {
  id: string;
  email: string;
  firstName: string | null;
  step: number;
  capturedAt: number | null;
  /** lm_<site>_magnet: which lead magnet started the sequence. */
  magnet: string | null;
  /** Any extra properties requested from searchDue. */
  properties: Record<string, string | null>;
};

export function createHubSpotLeadClient(token: string, fetchImpl: FetchLike = fetch): HubSpotLeadClient {
  const base = "https://api.hubapi.com/crm/v3/objects/contacts";
  const request = async (path: string, init: RequestInit) => {
    const response = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    const json = response.status === 204 ? {} : await response.json().catch(() => ({}));
    return { status: response.status, json: json as Record<string, unknown> };
  };
  return {
    async findByEmail(email, site) {
      const status = seqProp(site, "status");
      const { status: http, json } = await request(`/${encodeURIComponent(email)}?idProperty=email&properties=${status},lead_sites`, { method: "GET" });
      if (http === 404) return null;
      if (http !== 200) throw new Error(`HubSpot contact read failed (${http}).`);
      const props = (json.properties ?? {}) as Record<string, string | null>;
      return { id: String(json.id), status: props[status] ?? null, sites: props.lead_sites ?? null };
    },
    async getEmail(id) {
      const { status: http, json } = await request(`/${encodeURIComponent(id)}?properties=email`, { method: "GET" });
      if (http === 404) return null;
      if (http !== 200) throw new Error(`HubSpot contact read failed (${http}).`);
      return ((json.properties ?? {}) as Record<string, string | null>).email ?? null;
    },
    async upsertByEmail(email, properties) {
      const { status, json } = await request("/batch/upsert", {
        method: "POST",
        body: JSON.stringify({ inputs: [{ idProperty: "email", id: email, properties: { email, ...properties } }] }),
      });
      const result = (json.results as Array<{ id: string }> | undefined)?.[0];
      if ((status !== 200 && status !== 201) || !result?.id) throw new Error(`HubSpot upsert failed (${status}).`);
      return String(result.id);
    },
    async searchDue(site, now, limit, extraProperties = []) {
      const { status, json } = await request("/search", {
        method: "POST",
        body: JSON.stringify({
          limit,
          filterGroups: [
            {
              filters: [
                { propertyName: seqProp(site, "status"), operator: "EQ", value: "active" },
                { propertyName: seqProp(site, "next_at"), operator: "LTE", value: String(now.getTime()) },
              ],
            },
          ],
          sorts: [{ propertyName: seqProp(site, "next_at"), direction: "ASCENDING" }],
          properties: ["email", "firstname", seqProp(site, "step"), siteProp(site, "captured_at"), siteProp(site, "magnet"), ...extraProperties],
        }),
      });
      if (status !== 200) throw new Error(`HubSpot search failed (${status}).`);
      return ((json.results ?? []) as Array<{ id: string; properties: Record<string, string | null> }>).map((row) => {
        const captured = row.properties[siteProp(site, "captured_at")];
        return {
          id: String(row.id),
          email: row.properties.email ?? "",
          firstName: row.properties.firstname ?? null,
          step: Number(row.properties[seqProp(site, "step")] ?? 0) || 0,
          capturedAt: captured ? Date.parse(captured) || Number(captured) || null : null,
          magnet: row.properties[siteProp(site, "magnet")] ?? null,
          properties: row.properties,
        };
      });
    },
    async update(id, properties) {
      const { status } = await request(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ properties }) });
      if (status !== 200) throw new Error(`HubSpot update failed (${status}).`);
    },
  };
}

/* ------------------------------------------------------------------ */
/* beehiiv newsletter                                                  */
/* ------------------------------------------------------------------ */

export type NewsletterClient = {
  /**
   * Adds the person to the brand's newsletter. Only call it when they ticked the
   * box: that is fresh consent, so someone who unsubscribed earlier is reactivated.
   */
  subscribe(input: { email: string; site: LeadSite; magnet: string; brand: string; referringSite?: string }): Promise<"subscribed" | "inactive">;
  /** Unsubscribes the person from this publication, if they are on it. */
  unsubscribe(email: string): Promise<"unsubscribed" | "not_found">;
};

/**
 * beehiiv client for one publication, or null when the site has no beehiiv
 * settings (then sign-ups are skipped and logged by the caller).
 *   BEEHIIV_API_KEY           API key (Settings > API in beehiiv)
 *   BEEHIIV_PUBLICATION_ID    pub_... of the brand's publication
 *   BEEHIIV_NEWSLETTER_LIST_IDS  optional, comma-separated, when several
 *                             brands share one publication
 */
export function createNewsletterClient(
  env: Record<string, string | undefined>,
  fetchImpl: FetchLike = fetch,
): NewsletterClient | null {
  const apiKey = env.BEEHIIV_API_KEY?.trim();
  const publicationId = env.BEEHIIV_PUBLICATION_ID?.trim();
  if (!apiKey || !publicationId || !/^pub_[A-Za-z0-9-]+$/.test(publicationId)) return null;
  const listIds = (env.BEEHIIV_NEWSLETTER_LIST_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  const base = `https://api.beehiiv.com/v2/publications/${publicationId}/subscriptions`;
  const request = async (path: string, init: RequestInit) => {
    const response = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await response.json().catch(() => ({}))) as { data?: { id?: string; status?: string } };
    return { status: response.status, data: json.data ?? null };
  };
  const findId = async (email: string) => {
    const { status, data } = await request(`/by_email/${encodeURIComponent(email)}`, { method: "GET" });
    if (status === 404) return null;
    if (status !== 200 || !data?.id) throw new Error(`beehiiv lookup failed (${status}).`);
    return { id: data.id, status: data.status ?? null };
  };
  return {
    async subscribe({ email, site, magnet, brand, referringSite }) {
      const { status, data } = await request("", {
        method: "POST",
        body: JSON.stringify({
          email,
          reactivate_existing: true,
          send_welcome_email: false,
          utm_source: site,
          utm_medium: "lead_magnet",
          utm_campaign: magnet,
          ...(referringSite ? { referring_site: referringSite } : {}),
          custom_fields: [{ name: "brand", value: brand }],
          ...(listIds.length > 0 ? { newsletter_list_ids: listIds } : {}),
        }),
      });
      if (status !== 200 && status !== 201) throw new Error(`beehiiv sign-up failed (${status}).`);
      return data?.status === "inactive" ? "inactive" : "subscribed";
    },
    async unsubscribe(email) {
      const found = await findId(email);
      if (!found) return "not_found";
      const { status } = await request(`/${encodeURIComponent(found.id)}`, {
        method: "PUT",
        body: JSON.stringify({ unsubscribe: true }),
      });
      if (status !== 200) throw new Error(`beehiiv unsubscribe failed (${status}).`);
      return "unsubscribed";
    },
  };
}

/* ------------------------------------------------------------------ */
/* Runner                                                              */
/* ------------------------------------------------------------------ */

export type RunResult = { enabled: boolean; due: number; sent: number; completed: number; failed: number };

export async function runLeadSequence(input: {
  site: LeadSite;
  /** One sequence, or a choice per contact (for example by `contact.magnet`). Null = nothing to send. */
  sequence: readonly SequenceEmail[] | ((contact: DueContact) => readonly SequenceEmail[] | null);
  hubspot: HubSpotLeadClient;
  enabled: boolean;
  /** Return true to end this contact's sequence without sending (for example, they already booked). */
  skip?: (contact: DueContact) => Promise<boolean>;
  extraProperties?: readonly string[];
  send: (message: { to: string; subject: string; text: string; html: string; contactId: string; emailId: string }) => Promise<void>;
  render: (email: SequenceEmail, contact: DueContact) => { subject: string; text: string; html: string };
  now?: Date;
  limit?: number;
  log?: (entry: Record<string, unknown>) => void;
}): Promise<RunResult> {
  const now = input.now ?? new Date();
  const log = input.log ?? ((entry) => console.log(JSON.stringify({ scope: "lead-sequence", site: input.site, ...entry })));
  const due = await input.hubspot.searchDue(input.site, now, Math.min(input.limit ?? 50, 100), input.extraProperties);
  const result: RunResult = { enabled: input.enabled, due: due.length, sent: 0, completed: 0, failed: 0 };
  if (!input.enabled) {
    log({ event: "dry-run", due: due.length });
    return result;
  }
  for (const contact of due) {
    const sequence = typeof input.sequence === "function" ? input.sequence(contact) : input.sequence;
    const email = sequence?.[contact.step];
    if (!sequence || !email || !contact.email || (input.skip && (await input.skip(contact)))) {
      await input.hubspot.update(contact.id, { [seqProp(input.site, "status")]: "complete" });
      result.completed += 1;
      continue;
    }
    const next = sequence[contact.step + 1];
    const anchor = contact.capturedAt ?? now.getTime();
    // Claim first: advance the step so a crash or retry can never send twice.
    await input.hubspot.update(
      contact.id,
      next
        ? { [seqProp(input.site, "step")]: String(contact.step + 1), [seqProp(input.site, "next_at")]: String(Math.max(anchor + next.dayOffset * DAY, now.getTime() + DAY)) }
        : { [seqProp(input.site, "step")]: String(contact.step + 1), [seqProp(input.site, "status")]: "complete" },
    );
    try {
      const rendered = input.render(email, contact);
      await input.send({ to: contact.email, ...rendered, contactId: contact.id, emailId: email.id });
      result.sent += 1;
      if (!next) result.completed += 1;
    } catch (error) {
      result.failed += 1;
      log({ event: "send-failed", contactId: contact.id, emailId: email.id, error: error instanceof Error ? error.message : "unknown" });
    }
  }
  log({ event: "run", ...result });
  return result;
}

/** Shared-secret check for the cron route (Vercel sends `Authorization: Bearer $CRON_SECRET`). */
export function isAuthorisedCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
