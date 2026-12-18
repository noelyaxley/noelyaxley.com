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
  utmCampaign: "system-guide",
  marketingConsent: false,
};

type Call = { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> | null };

function fakeFetch(options: { existingStatus?: string | null; resendStatus?: number; hubspotStatus?: number } = {}) {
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
      if (options.existingStatus === undefined) return Response.json({}, { status: 404 });
      return Response.json({ id: "101", properties: { lm_seq_noelyaxley_status: options.existingStatus } });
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
    expect(props).toMatchObject({ email: "sam@example.com", lead_site: "noelyaxley", lm_magnet: "system-guide", lm_seq_noelyaxley_status: "no_consent" });
    expect(props).not.toHaveProperty("lm_marketing_consent");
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
    expect(props.lm_marketing_consent).toBe("true");
    expect(props.lm_consent_wording).toContain(LEAD_CONSENT_LABEL);
  });

  it("never re-enrols a contact who unsubscribed, even with the box ticked", async () => {
    const { fetcher, calls } = fakeFetch({ existingStatus: "unsubscribed" });
    await createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} })({ ...LEAD, marketingConsent: true });
    const props = upsertProperties(calls)!;
    expect(props).not.toHaveProperty("lm_seq_noelyaxley_status");
    expect(props).not.toHaveProperty("lm_marketing_consent");
    // Email 1 is the thing they asked for, so it is still sent.
    expect(calls.filter((call) => call.url === "https://api.resend.com/emails")).toHaveLength(1);
  });

  it("does nothing for enquiries from other pages", async () => {
    const { fetcher } = fakeFetch();
    const capture = createSystemGuideCapture({ env: ENV, fetch: fetcher, log: () => {} });
    await capture({ ...LEAD, utmCampaign: undefined, marketingConsent: true });
    await capture({ ...LEAD, utmCampaign: "spring-ads" });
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
        { event: "capture-failed", error: "HubSpot contact read failed (500)." },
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
});
