import { describe, expect, it, vi } from "vitest";
import { LEAD_CONSENT_LABEL } from "@/lib/lead-sequence/consent-label";
import { consentWording } from "@/lib/lead-sequence/lead-sequence";
import { createSystemGuideCapture, type StoredLeadForSequence } from "@/lib/lead-sequence/system-guide";
import { BRAND_NAME } from "@/lib/site";
import { buildSystemGuideEmailText } from "@/lib/system-guide";

const ENV = {
  RESEND_API_KEY: "re_key",
  BRIEF_RECEIPT_FROM_EMAIL: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
  HUBSPOT_ACCESS_TOKEN: "hs-token",
};

const LEAD: StoredLeadForSequence = {
  submissionId: "8f14e45f-ceea-4c6a-9e0b-2f1c3f1a7a11",
  name: "Sam Lee",
  email: "sam@example.com",
  leadMagnet: "system-guide",
  marketingConsent: false,
};

type Call = { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> | null };

const BEEHIIV_ENV = { BEEHIIV_API_KEY: "bh-key", BEEHIIV_PUBLICATION_ID: "pub_00000000-0000-0000-0000-000000000000" };
const BEEHIIV_URL = `https://api.beehiiv.com/v2/publications/${BEEHIIV_ENV.BEEHIIV_PUBLICATION_ID}/subscriptions`;
const V1_PROPERTIES = ["lm_magnet", "lm_captured_at", "lm_marketing_consent", "lm_consent_at", "lm_consent_wording"];

function fakeFetch(
  options: {
    existingStatus?: string | null;
    existingSites?: string | null;
    resendStatus?: number;
    hubspotStatus?: number;
    /** Status for the contact read only (the upsert still succeeds). */
    readStatus?: number;
    beehiivStatus?: number;
  } = {},
) {
  const calls: Call[] = [];
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    });
    if (url === "https://api.resend.com/emails") {
      const status = options.resendStatus ?? 200;
      return Response.json(status === 200 ? { id: "msg_1" } : { name: "validation_error" }, { status });
    }
    if (url.startsWith("https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert")) {
      const status = options.hubspotStatus ?? 200;
      return Response.json(status === 200 ? { results: [{ id: "101" }] } : {}, { status });
    }
    if (url.startsWith("https://api.hubapi.com/crm/v3/objects/contacts/")) {
      if (options.hubspotStatus && options.hubspotStatus !== 200) return Response.json({}, { status: options.hubspotStatus });
      if (options.readStatus && options.readStatus !== 200) return Response.json({}, { status: options.readStatus });
      if (options.existingStatus === undefined && options.existingSites === undefined) return Response.json({}, { status: 404 });
      return Response.json({
        id: "101",
        properties: { lm_seq_noelyaxley_status: options.existingStatus ?? null, lead_sites: options.existingSites ?? null },
      });
    }
    if (url === BEEHIIV_URL) {
      const status = options.beehiivStatus ?? 201;
      return Response.json(status < 300 ? { data: { id: "sub_1", status: "validating" } } : { errors: [] }, { status });
    }
    throw new Error(`Unexpected request in test: ${url}`);
  });
  return { fetcher: fetcher as unknown as typeof fetch, calls };
}

function upsertProperties(calls: Call[]) {
  const upsert = calls.find((call) => call.url.endsWith("/batch/upsert"));
  const inputs = upsert?.body?.inputs as Array<{ properties: Record<string, string> }> | undefined;
  return inputs?.[0]?.properties;
}

describe("system-guide capture after a stored enquiry", () => {
  it("labels the checkbox with the exact wording stored on the contact", () => {
    expect(LEAD_CONSENT_LABEL).toBe(consentWording(BRAND_NAME));
  });

  it("sends email 1 through Resend with the submission idempotency key, box unticked", async () => {
    const { fetcher, calls } = fakeFetch();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })(LEAD);
    const resend = calls.filter((call) => call.url === "https://api.resend.com/emails");
    expect(resend).toHaveLength(1);
    expect(resend[0].headers["idempotency-key"]).toBe(`system-guide-email-1/${LEAD.submissionId}`);
    expect(resend[0].headers.authorization).toBe("Bearer re_key");
    expect(resend[0].body).toMatchObject({
      from: ENV.BRIEF_RECEIPT_FROM_EMAIL,
      to: ["sam@example.com"],
      reply_to: "noel@noelyaxley.com",
      subject: "From an idea to a working project",
      text: buildSystemGuideEmailText({ name: "Sam Lee" }),
    });
  });

  it("unticked box records the capture with no consent and no active sequence", async () => {
    const { fetcher, calls } = fakeFetch();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })(LEAD);
    const props = upsertProperties(calls);
    expect(props).toMatchObject({
      email: "sam@example.com",
      lead_site: "noelyaxley",
      lead_sites: "noelyaxley",
      lm_noelyaxley_magnet: "system-guide",
      lm_seq_noelyaxley_status: "no_consent",
    });
    expect(props).not.toHaveProperty("lm_noelyaxley_consent");
    for (const v1 of V1_PROPERTIES) expect(props).not.toHaveProperty(v1);
    expect(props).not.toHaveProperty("lm_seq_noelyaxley_next_at");
    const read = calls.find((call) => call.method === "GET");
    expect(read?.headers.authorization).toBe("Bearer hs-token");
  });

  it("ticked box starts the sequence with the consent wording", async () => {
    const { fetcher, calls } = fakeFetch();
    const before = Date.now();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const props = upsertProperties(calls)!;
    expect(props.lm_seq_noelyaxley_status).toBe("active");
    expect(props.lm_seq_noelyaxley_step).toBe("0");
    expect(Number(props.lm_seq_noelyaxley_next_at)).toBeGreaterThanOrEqual(before + 3 * 86_400_000);
    expect(props.lm_noelyaxley_consent).toBe("granted");
    expect(props.lm_noelyaxley_consent_wording).toContain(LEAD_CONSENT_LABEL);
    for (const v1 of V1_PROPERTIES) expect(props).not.toHaveProperty(v1);
  });

  it("re-enrols a contact who unsubscribed when they tick the box again", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: "unsubscribed" });
    const before = Date.now();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const props = upsertProperties(calls)!;
    expect(props.lm_noelyaxley_consent).toBe("granted");
    expect(Number(props.lm_noelyaxley_consent_at)).toBeGreaterThanOrEqual(before);
    expect(props.lm_noelyaxley_consent_wording).toContain(LEAD_CONSENT_LABEL);
    expect(props.hs_legal_basis).toBe("Freely given consent from contact");
    expect(props.lm_seq_noelyaxley_status).toBe("active");
    expect(props.lm_seq_noelyaxley_step).toBe("0");
    expect(Number(props.lm_seq_noelyaxley_next_at)).toBeGreaterThanOrEqual(before + 3 * 86_400_000);
    expect(calls.filter((call) => call.url === "https://api.resend.com/emails")).toHaveLength(1);
  });

  it("never changes an unsubscribe when the box is left unticked", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: "unsubscribed" });
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })(LEAD);
    const props = upsertProperties(calls)!;
    expect(props).not.toHaveProperty("lm_seq_noelyaxley_status");
    expect(props).not.toHaveProperty("lm_seq_noelyaxley_step");
    expect(props).not.toHaveProperty("lm_seq_noelyaxley_next_at");
    expect(props).not.toHaveProperty("lm_noelyaxley_consent");
    expect(props).not.toHaveProperty("hs_legal_basis");
    // Email 1 is the thing they asked for, so it is still sent.
    expect(calls.filter((call) => call.url === "https://api.resend.com/emails")).toHaveLength(1);
  });

  it("an unreadable contact who ticks the box gets consent and the sequence, without lead_sites", async () => {
    const { fetcher, calls } = fakeFetch({ readStatus: 500 });
    const log = vi.fn();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log })({ ...LEAD, marketingConsent: true });
    const props = upsertProperties(calls)!;
    expect(props.lm_noelyaxley_consent).toBe("granted");
    expect(props.hs_legal_basis).toBe("Freely given consent from contact");
    expect(props.lm_seq_noelyaxley_status).toBe("active");
    expect(props.lm_seq_noelyaxley_step).toBe("0");
    expect(props.lm_noelyaxley_magnet).toBe("system-guide");
    expect(props).not.toHaveProperty("lead_sites");
    expect(log).toHaveBeenCalledWith({ event: "capture-read-failed", error: "HubSpot contact read failed (500)." });
  });

  it("an unreadable contact without a tick gets only the capture", async () => {
    const { fetcher, calls } = fakeFetch({ readStatus: 500 });
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })(LEAD);
    const props = upsertProperties(calls)!;
    expect(props).toMatchObject({ email: "sam@example.com", lead_site: "noelyaxley", lm_noelyaxley_magnet: "system-guide" });
    expect(props).not.toHaveProperty("lead_sites");
    expect(props).not.toHaveProperty("lm_noelyaxley_consent");
    expect(props).not.toHaveProperty("hs_legal_basis");
    expect(Object.keys(props).filter((key) => key.startsWith("lm_seq_"))).toEqual([]);
  });

  it("does nothing for enquiries without the lead-magnet marker", async () => {
    const { fetcher } = fakeFetch();
    const capture = createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} });
    await capture({ ...LEAD, leadMagnet: undefined, marketingConsent: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("skips HubSpot without a token, logs that once, and still sends email 1", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    const capture = createSystemGuideCapture({ env: { ...ENV, HUBSPOT_ACCESS_TOKEN: undefined }, fetch: fetcher, log });
    await capture(LEAD);
    await capture({ ...LEAD, submissionId: "9f14e45f-ceea-4c6a-9e0b-2f1c3f1a7a11" });
    expect(calls.every((call) => call.url === "https://api.resend.com/emails")).toBe(true);
    expect(calls).toHaveLength(2);
    expect(log.mock.calls.filter(([entry]) => entry.reason === "hubspot-token-not-configured")).toHaveLength(1);
  });

  it("swallows provider failures and logs no personal data", async () => {
    const { fetcher } = fakeFetch({ resendStatus: 422, hubspotStatus: 500 });
    const log = vi.fn();
    await expect(createSystemGuideCapture({ env: ENV, fetch: fetcher, log })(LEAD)).resolves.toBeUndefined();
    const events = log.mock.calls.map(([entry]) => entry);
    expect(events).toEqual(
      expect.arrayContaining([
        { event: "email-1-failed", error: "Resend send rejected (permanent_rejection)." },
        { event: "capture-read-failed", error: "HubSpot contact read failed (500)." },
        { event: "capture-failed", error: "HubSpot upsert failed (500)." },
      ]),
    );
    expect(JSON.stringify(events)).not.toMatch(/sam|example\.com|Lee/i);
  });

  it("logs a network error without its message", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("fetch failed for https://api.hubapi.com/crm/v3/objects/contacts/sam%40example.com");
    }) as unknown as typeof fetch;
    const log = vi.fn();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log })(LEAD);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/sam|example/i);
    expect(log).toHaveBeenCalledWith({ event: "capture-failed", error: "request-error" });
  });

  it("skips email 1 when Resend is not configured", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    await createSystemGuideCapture({ env: { HUBSPOT_ACCESS_TOKEN: "hs-token" }, fetch: fetcher, log })(LEAD);
    expect(calls.some((call) => call.url === "https://api.resend.com/emails")).toBe(false);
    expect(log).toHaveBeenCalledWith({ event: "email-1-skipped", reason: "resend-not-configured" });
  });

  it("keeps the other brands in lead_sites and writes no property of another brand", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: null, existingSites: "upscalepm" });
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const props = upsertProperties(calls)!;
    expect(props.lead_sites).toBe("noelyaxley;upscalepm");
    expect(Object.keys(props).filter((key) => key.includes("upscalepm"))).toEqual([]);
    expect(calls.find((call) => call.method === "GET")?.url).toContain("lead_sites");
  });
});

describe("beehiiv newsletter sign-up after a stored enquiry", () => {
  const beehiivCalls = (calls: Call[]) => calls.filter((call) => call.url.startsWith("https://api.beehiiv.com/"));

  it("ticked box signs the person up once for this brand, reactivating an earlier unsubscribe", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log })({ ...LEAD, marketingConsent: true });
    const signUps = beehiivCalls(calls);
    expect(signUps).toHaveLength(1);
    expect(signUps[0].method).toBe("POST");
    expect(signUps[0].headers.authorization).toBe("Bearer bh-key");
    expect(signUps[0].body).toMatchObject({
      email: "sam@example.com",
      reactivate_existing: true,
      send_welcome_email: false,
      utm_source: "noelyaxley",
      utm_medium: "lead_magnet",
      utm_campaign: "system-guide",
      referring_site: "https://noelyaxley.com",
      custom_fields: [{ name: "brand", value: BRAND_NAME }],
    });
    // The sign-up happens only after the HubSpot capture is saved.
    expect(calls.findIndex((call) => call.url.endsWith("/batch/upsert"))).toBeLessThan(calls.indexOf(signUps[0]));
    expect(log).toHaveBeenCalledWith({ event: "newsletter", outcome: "subscribed" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/sam|example\.com/i);
  });

  it("unticked box never signs anyone up", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log })(LEAD);
    expect(beehiivCalls(calls)).toHaveLength(0);
    expect(log.mock.calls.some(([entry]) => entry.event === "newsletter")).toBe(false);
  });

  it("resubscribes a contact who unsubscribed from this brand when they tick the box again", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: "unsubscribed" });
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const signUps = beehiivCalls(calls);
    expect(signUps).toHaveLength(1);
    expect(signUps[0].body).toMatchObject({ reactivate_existing: true, send_welcome_email: false });
  });

  it("never calls beehiiv for a contact who unsubscribed and leaves the box unticked", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: "unsubscribed" });
    const log = vi.fn();
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log })(LEAD);
    expect(beehiivCalls(calls)).toHaveLength(0);
    expect(log.mock.calls.some(([entry]) => entry.event === "newsletter")).toBe(false);
  });

  it("signs up an unreadable contact who ticks the box, after the capture is saved", async () => {
    const { fetcher, calls } = fakeFetch({ readStatus: 500 });
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const signUps = beehiivCalls(calls);
    expect(signUps).toHaveLength(1);
    expect(signUps[0].body).toMatchObject({ reactivate_existing: true, send_welcome_email: false });
    expect(calls.findIndex((call) => call.url.endsWith("/batch/upsert"))).toBeLessThan(calls.indexOf(signUps[0]));
  });

  it("never signs up an unreadable contact who leaves the box unticked", async () => {
    const { fetcher, calls } = fakeFetch({ readStatus: 500 });
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log: () => {} })(LEAD);
    expect(beehiivCalls(calls)).toHaveLength(0);
  });

  it("a beehiiv failure does not fail the capture or email 1", async () => {
    const { fetcher, calls } = fakeFetch({ beehiivStatus: 500 });
    const log = vi.fn();
    await expect(
      createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log })({ ...LEAD, marketingConsent: true }),
    ).resolves.toBeUndefined();
    expect(upsertProperties(calls)?.lm_noelyaxley_consent).toBe("granted");
    expect(calls.filter((call) => call.url === "https://api.resend.com/emails")).toHaveLength(1);
    expect(beehiivCalls(calls)).toHaveLength(1);
    expect(log).toHaveBeenCalledWith({ event: "newsletter", outcome: "failed (500)" });
    expect(log.mock.calls.some(([entry]) => entry.event === "capture-failed")).toBe(false);
  });

  it("a beehiiv network error is logged without its message", async () => {
    const { fetcher: base } = fakeFetch();
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).startsWith("https://api.beehiiv.com/")) throw new TypeError("fetch failed for sam@example.com");
      return base(input, init);
    }) as unknown as typeof fetch;
    const log = vi.fn();
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log })({ ...LEAD, marketingConsent: true });
    expect(log).toHaveBeenCalledWith({ event: "newsletter", outcome: "failed (request-error)" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/sam|example/i);
  });

  it("without beehiiv settings the capture still succeeds and the skip is logged", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log })({ ...LEAD, marketingConsent: true });
    expect(upsertProperties(calls)?.lm_noelyaxley_consent).toBe("granted");
    expect(beehiivCalls(calls)).toHaveLength(0);
    expect(log).toHaveBeenCalledWith({ event: "newsletter", outcome: "skipped-not-configured" });
  });

  it("without a HubSpot token, a ticked box still signs up and an unticked box does not", async () => {
    const { fetcher, calls } = fakeFetch();
    const log = vi.fn();
    const capture = createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV, HUBSPOT_ACCESS_TOKEN: undefined }, fetch: fetcher, log });
    await capture({ ...LEAD, marketingConsent: true });
    await capture({ ...LEAD, submissionId: "9f14e45f-ceea-4c6a-9e0b-2f1c3f1a7a11", marketingConsent: false });
    expect(calls.some((call) => call.url.startsWith("https://api.hubapi.com/"))).toBe(false);
    expect(beehiivCalls(calls)).toHaveLength(1);
    expect(log).toHaveBeenCalledWith({ event: "newsletter", outcome: "subscribed" });
  });

  it("does not sign up when the HubSpot capture cannot be saved", async () => {
    const { fetcher, calls } = fakeFetch({ hubspotStatus: 500 });
    await createSystemGuideCapture({ env: { ...ENV, ...BEEHIIV_ENV }, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    expect(beehiivCalls(calls)).toHaveLength(0);
  });
});
