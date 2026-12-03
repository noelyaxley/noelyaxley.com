import { describe, expect, it, vi } from "vitest";
import {
  buildHubSpotPayload,
  getHubSpotConfig,
  submitHubSpotForm,
} from "@/lib/leads/hubspot";
import type { HubSpotDeliveryLead } from "@/lib/leads/delivery-store";

const lead: HubSpotDeliveryLead = {
  id: "7",
  submissionId: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  origin: "homepage",
  name: "Ada Lovelace",
  email: "ada@example.com",
  projectNeed: "A labelled production smoke-test enquiry for a client portal.",
  utmSource: "google",
  utmMedium: "cpc",
  utmCampaign: "studio-test",
  createdAt: new Date("2026-11-28T00:00:00.000Z"),
  attemptCount: 1,
};

const config = { portalId: "123456", formId: "form-guid" };

describe("HubSpot form submission", () => {
  it("uses only the dedicated form fields and valid page context", () => {
    const payload = buildHubSpotPayload(lead);
    expect(payload.fields).toEqual([
      { name: "email", value: "ada@example.com" },
      { name: "firstname", value: "Ada" },
      { name: "lastname", value: "Lovelace" },
      {
        name: "message",
        value: expect.stringContaining(`Submission reference: ${lead.submissionId}`),
      },
    ]);
    expect(payload.fields[3]?.value).toContain("Origin: Homepage project brief");
    expect(payload.fields[3]?.value).toContain(lead.projectNeed);
    expect(payload.fields[3]?.value).toContain("UTM campaign: studio-test");
    expect(payload.context).toEqual({
      pageUri: "https://noelyaxley.com/",
      pageName: "AI Creative by Noel Yaxley — AI automation, websites and software in Sydney.",
    });
    expect(payload).not.toHaveProperty("legalConsentOptions");
    expect(payload).not.toHaveProperty("skipValidation");
  });

  it("uses the /start page context and keeps a one-part name valid", () => {
    const payload = buildHubSpotPayload({ ...lead, origin: "start", name: "Prince" });
    expect(payload.fields[1]).toEqual({ name: "firstname", value: "Prince" });
    expect(payload.fields[2]).toEqual({ name: "lastname", value: "" });
    expect(payload.context).toEqual({
      pageUri: "https://noelyaxley.com/start",
      pageName: "Start a website or software project | AI Creative by Noel Yaxley",
    });
  });

  it("includes stored callback details in HubSpot's existing message field", () => {
    const projectNeed = `${lead.projectNeed}\n\nPreferred callback (Australia/Sydney):\nDate: 2099-05-01\nTime: 09:30\nPhone: 0412 345 678`;
    const payload = buildHubSpotPayload({ ...lead, projectNeed });
    expect(payload.fields).toHaveLength(4);
    expect(payload.fields[3]).toEqual({
      name: "message",
      value: expect.stringContaining("Preferred callback (Australia/Sydney):"),
    });
    expect(payload.fields[3]?.value).toContain("Phone: 0412 345 678");
  });

  it("posts to the public form endpoint and accepts a successful response", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await expect(submitHubSpotForm(lead, config, fetcher)).resolves.toEqual({
      kind: "delivered",
      status: 200,
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.hsforms.com/submissions/v3/integration/submit/123456/form-guid",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("retries a definite transient rejection and respects Retry-After", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response("rate limited", { status: 429, headers: { "Retry-After": "42" } }),
    );
    await expect(submitHubSpotForm(lead, config, fetcher)).resolves.toEqual({
      kind: "retry",
      status: 429,
      retryAfterMs: 42_000,
    });
  });

  it("parks network errors as an unknown provider outcome", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("timeout after send"));
    await expect(submitHubSpotForm(lead, config, fetcher)).resolves.toEqual({
      kind: "unknown",
      status: null,
    });
  });

  it("parks an ambiguous server response without automatic retry", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("upstream failed", { status: 502 }));
    await expect(submitHubSpotForm(lead, config, fetcher)).resolves.toEqual({
      kind: "unknown",
      status: 502,
    });
  });

  it("does not retry a definite permanent rejection", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("invalid", { status: 400 }));
    await expect(submitHubSpotForm(lead, config, fetcher)).resolves.toEqual({
      kind: "rejected",
      status: 400,
    });
  });

  it("requires both server-side form identifiers", () => {
    expect(getHubSpotConfig({ HUBSPOT_PORTAL_ID: "123", HUBSPOT_FORM_ID: "abc" })).toEqual({
      portalId: "123",
      formId: "abc",
    });
    expect(getHubSpotConfig({ HUBSPOT_PORTAL_ID: "123" })).toBeNull();
  });
});
