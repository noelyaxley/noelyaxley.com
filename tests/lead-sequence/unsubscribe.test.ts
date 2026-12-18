import { afterEach, describe, expect, it, vi } from "vitest";

import { handleUnsubscribeGet, handleUnsubscribePost } from "@/lib/lead-sequence/unsubscribe";
import { unsubscribeUrl } from "@/lib/lead-sequence/lead-sequence";

const SECRET = "u".repeat(40);
const env = { LEAD_SEQUENCE_SECRET: SECRET, HUBSPOT_ACCESS_TOKEN: "hs-token" } as Record<string, string | undefined>;
const validUrl = unsubscribeUrl("https://noelyaxley.com", "101", "noelyaxley", SECRET);

function makeFetch(status = 200) {
  return vi.fn(async () => new Response("{}", { status }));
}

function get(url: string, e = env, f = makeFetch()) {
  return { f, response: handleUnsubscribeGet(new Request(url), { env: e, fetch: f as unknown as typeof fetch }) };
}

async function post(url: string, e = env, f = makeFetch()) {
  const response = await handleUnsubscribePost(new Request(url, { method: "POST" }), {
    env: e,
    fetch: f as unknown as typeof fetch,
  });
  return { f, response };
}

function tamper(url: string) {
  const u = new URL(url);
  const t = u.searchParams.get("t") ?? "";
  u.searchParams.set("t", (t[0] === "A" ? "B" : "A") + t.slice(1));
  return u.toString();
}

function withParams(url: string, mutate: (u: URL) => void) {
  const u = new URL(url);
  mutate(u);
  return u.toString();
}

const invalidUrls: Record<string, string> = {
  "tampered token": tamper(validUrl),
  "wrong contact id": withParams(validUrl, (u) => u.searchParams.set("c", "102")),
  "token for another site": unsubscribeUrl("https://noelyaxley.com", "101", "upscalepm", SECRET),
  "missing token": withParams(validUrl, (u) => u.searchParams.delete("t")),
  "missing contact": withParams(validUrl, (u) => u.searchParams.delete("c")),
  "no params": "https://noelyaxley.com/api/lead-sequence/unsubscribe",
  "token signed with a different secret": unsubscribeUrl("https://noelyaxley.com", "101", "noelyaxley", "x".repeat(40)),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("unsubscribe GET", () => {
  it("shows a confirmation form without writing to HubSpot", async () => {
    const { f, response } = get(validUrl);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    const html = await response.text();
    expect(html).toContain('<form method="post"');
    expect(html).toContain("Unsubscribe from AI Creative by Noel Yaxley emails</button>");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(f).not.toHaveBeenCalled();
  });
});

describe("unsubscribe POST", () => {
  it("marks the contact unsubscribed in HubSpot", async () => {
    const { f, response } = await post(validUrl);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.hubapi.com/crm/v3/objects/contacts/101");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      properties: { lm_seq_noelyaxley_status: "unsubscribed", lm_marketing_consent: "false" },
    });
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer hs-token");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("You&#039;re unsubscribed");
  });

  it("returns 503 and does not claim success when HubSpot fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { response } = await post(validUrl, env, makeFetch(500));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toMatch(/unsubscribed/i);
    errorSpy.mockRestore();
  });

  it("returns 503 without calling HubSpot when the token is not configured", async () => {
    const { f, response } = await post(validUrl, { ...env, HUBSPOT_ACCESS_TOKEN: undefined });
    expect(response.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
});

describe.each(Object.entries(invalidUrls))("invalid link: %s", (_name, url) => {
  it("GET returns 400 with noindex and no-store, no HubSpot call", () => {
    const { f, response } = get(url);
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(f).not.toHaveBeenCalled();
  });

  it("POST returns 400 with noindex and no-store, no HubSpot call", async () => {
    const { f, response } = await post(url);
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(f).not.toHaveBeenCalled();
  });
});
