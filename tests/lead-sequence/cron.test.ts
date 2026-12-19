import { afterEach, describe, expect, it, vi } from "vitest";

import { handleLeadSequenceCron } from "@/lib/lead-sequence/cron";
import vercelConfig from "../../vercel.json";

const CRON_SECRET = "cron-secret-0123456789";
const NOW = new Date("2026-12-18T00:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const SEARCH_URL = "https://api.hubapi.com/crm/v3/objects/contacts/search";
const RESEND_URL = "https://api.resend.com/emails";

const baseEnv = {
  CRON_SECRET,
  LEAD_SEQUENCE_SECRET: "s".repeat(40),
  HUBSPOT_ACCESS_TOKEN: "hs-token",
  RESEND_API_KEY: "re_key",
  BRIEF_RECEIPT_FROM_EMAIL: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
} as Record<string, string | undefined>;

function request(auth: string | null = `Bearer ${CRON_SECRET}`) {
  return new Request("https://noelyaxley.com/api/cron/lead-sequence", {
    headers: auth === null ? {} : { authorization: auth },
  });
}

function row(id: string, email: string, firstname: string) {
  return {
    id,
    properties: {
      email,
      firstname,
      lm_seq_noelyaxley_step: "0",
      lm_noelyaxley_captured_at: String(NOW.getTime() - 4 * DAY),
      lm_noelyaxley_magnet: "system-guide",
    },
  };
}

type Call = { kind: "search" | "patch" | "resend"; url: string; init: RequestInit; id?: string };

function makeFetch(opts: {
  rows?: ReturnType<typeof row>[];
  searchStatus?: number;
  resend?: (call: Call, body: { to: string[] }) => Response;
}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const initv = init ?? {};
    if (url === SEARCH_URL) {
      calls.push({ kind: "search", url, init: initv });
      if ((opts.searchStatus ?? 200) !== 200) return new Response("{}", { status: opts.searchStatus });
      return Response.json({ results: opts.rows ?? [] });
    }
    const patch = url.match(/^https:\/\/api\.hubapi\.com\/crm\/v3\/objects\/contacts\/(\d+)$/);
    if (patch && initv.method === "PATCH") {
      calls.push({ kind: "patch", url, init: initv, id: patch[1] });
      return Response.json({});
    }
    if (url === RESEND_URL) {
      const call: Call = { kind: "resend", url, init: initv };
      calls.push(call);
      const body = JSON.parse(String(initv.body));
      return opts.resend ? opts.resend(call, body) : Response.json({ id: "msg_1" });
    }
    throw new Error(`Unexpected fetch ${url}`);
  });
  return { fetchMock, calls };
}

function run(env: Record<string, string | undefined>, fetchMock: ReturnType<typeof vi.fn>, auth?: string | null) {
  return handleLeadSequenceCron(request(auth), {
    env,
    fetch: fetchMock as unknown as typeof fetch,
    now: NOW,
    log: () => {},
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lead sequence cron", () => {
  it("is scheduled daily at 22:00 UTC alongside the existing crons", () => {
    expect(vercelConfig.crons).toContainEqual({ path: "/api/cron/lead-sequence", schedule: "0 22 * * *" });
    expect(vercelConfig.crons).toHaveLength(4);
  });

  it("returns 401 when the Authorization header is missing or wrong", async () => {
    const { fetchMock } = makeFetch({});
    expect((await run(baseEnv, fetchMock, null)).status).toBe(401);
    expect((await run(baseEnv, fetchMock, "Bearer wrong-secret-0123456789")).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 { configured: false } when HubSpot token or sequence secret is missing", async () => {
    const { fetchMock } = makeFetch({});
    for (const key of ["HUBSPOT_ACCESS_TOKEN", "LEAD_SEQUENCE_SECRET"]) {
      const response = await run({ ...baseEnv, [key]: undefined }, fetchMock);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ configured: false });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when sending is enabled but Resend is not configured", async () => {
    const { fetchMock } = makeFetch({});
    const response = await run(
      { ...baseEnv, LEAD_SEQUENCE_SENDING_ENABLED: "true", RESEND_API_KEY: undefined },
      fetchMock,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ configured: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([undefined, "false"])("is a dry run when LEAD_SEQUENCE_SENDING_ENABLED is %s", async (flag) => {
    const { fetchMock, calls } = makeFetch({ rows: [row("101", "a@example.com", "Ann"), row("102", "b@example.com", "Bob")] });
    const response = await run({ ...baseEnv, LEAD_SEQUENCE_SENDING_ENABLED: flag }, fetchMock);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ enabled: false, due: 2, sent: 0, completed: 0, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(calls.map((c) => c.kind)).toEqual(["search"]);
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.filterGroups[0].filters).toContainEqual({
      propertyName: "lm_seq_noelyaxley_status",
      operator: "EQ",
      value: "active",
    });
  });

  it("claims each contact in HubSpot before sending its email", async () => {
    const { fetchMock, calls } = makeFetch({ rows: [row("101", "a@example.com", "Ann"), row("102", "b@example.com", "Bob")] });
    const response = await run({ ...baseEnv, LEAD_SEQUENCE_SENDING_ENABLED: "true" }, fetchMock);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ enabled: true, due: 2, sent: 2, completed: 0, failed: 0 });

    const resends = calls.filter((c) => c.kind === "resend");
    expect(resends).toHaveLength(2);
    expect(calls.filter((c) => c.kind === "patch")).toHaveLength(2);

    const capturedAt = NOW.getTime() - 4 * DAY;
    const contacts = [
      { id: "101", email: "a@example.com", name: "Ann" },
      { id: "102", email: "b@example.com", name: "Bob" },
    ];
    for (const contact of contacts) {
      const patchIndex = calls.findIndex((c) => c.kind === "patch" && c.id === contact.id);
      const resendIndex = calls.findIndex(
        (c) => c.kind === "resend" && JSON.parse(String(c.init.body)).to[0] === contact.email,
      );
      expect(patchIndex).toBeGreaterThan(-1);
      expect(resendIndex).toBeGreaterThan(patchIndex);

      expect(JSON.parse(String(calls[patchIndex].init.body))).toEqual({
        properties: {
          lm_seq_noelyaxley_step: "1",
          lm_seq_noelyaxley_next_at: String(capturedAt + 7 * DAY),
        },
      });

      const resend = calls[resendIndex];
      const headers = resend.init.headers as Record<string, string>;
      expect(headers["Idempotency-Key"]).toBe(
        `lead-sequence-v1/noelyaxley/${contact.id}/upscale-build-one-database`,
      );
      const body = JSON.parse(String(resend.init.body));
      expect(body.to).toEqual([contact.email]);
      expect(body.subject).toBe("One database for the office and the site");
      expect(body.text.startsWith(`Hi ${contact.name},`)).toBe(true);
      expect(body.text).toContain(
        `Unsubscribe: https://noelyaxley.com/api/lead-sequence/unsubscribe?c=${contact.id}&t=`,
      );
      expect(body.text).toContain("AI Creative by Noel Yaxley, noel@noelyaxley.com");
      expect(body.text).not.toContain("{{");
    }
  });

  it("counts a Resend rejection as failed, keeps the claim and does not retry", async () => {
    const { fetchMock, calls } = makeFetch({
      rows: [row("101", "a@example.com", "Ann"), row("102", "b@example.com", "Bob")],
      resend: (_call, body) =>
        body.to[0] === "a@example.com"
          ? Response.json({ name: "validation_error" }, { status: 422 })
          : Response.json({ id: "msg_2" }),
    });
    const response = await run({ ...baseEnv, LEAD_SEQUENCE_SENDING_ENABLED: "true" }, fetchMock);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ enabled: true, due: 2, sent: 1, completed: 0, failed: 1 });
    expect(calls.filter((c) => c.kind === "patch" && c.id === "101")).toHaveLength(1);
    expect(calls.filter((c) => c.kind === "resend")).toHaveLength(2);
  });

  it("returns 500 { status: failed } when the HubSpot search fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { fetchMock } = makeFetch({ searchStatus: 500 });
    const response = await run({ ...baseEnv, LEAD_SEQUENCE_SENDING_ENABLED: "true" }, fetchMock);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ status: "failed" });
    errorSpy.mockRestore();
  });
});
