import type { Sql } from "postgres";
import { describe, expect, it, vi } from "vitest";
import { drainHubSpotDeliveries } from "@/lib/leads/delivery";

const rawLead = {
  id: "7",
  submission_id: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  origin: "start",
  name: "Ada Lovelace",
  email: "ada@example.com",
  project_need: "Build a clearer customer enquiry path.",
  utm_source: null,
  utm_medium: null,
  utm_campaign: null,
  created_at: new Date("2026-11-28T00:00:00.000Z"),
  hubspot_attempt_count: 1,
};

function sqlSequence(...results: unknown[]) {
  return vi.fn().mockImplementation(() => Promise.resolve(results.shift())) as unknown as Sql;
}

describe("drainHubSpotDeliveries", () => {
  it("claims and finalizes one delivery without allowing a second claim", async () => {
    const sql = sqlSequence([], [rawLead], [{ id: "7" }], []);
    const submit = vi.fn().mockResolvedValue({ kind: "delivered", status: 200 });
    const now = vi.fn(() => new Date("2026-11-28T00:01:00.000Z"));

    await expect(drainHubSpotDeliveries({
      sql,
      config: { portalId: "123", formId: "abc" },
      submit,
      now,
      createLeaseId: () => "a7b69214-6015-47e7-a335-ce48062fe7a4",
    })).resolves.toMatchObject({
      status: "completed",
      claimed: 1,
      delivered: 1,
    });

    expect(submit).toHaveBeenCalledOnce();
    const claimSql = (sql as unknown as ReturnType<typeof vi.fn>).mock.calls[1][0]
      .join(" ");
    expect(claimSql).toContain("FOR UPDATE SKIP LOCKED");
    expect(claimSql).toContain("hubspot_delivery_state IN ('pending', 'retry')");
  });

  it("parks an unknown outcome instead of retrying it", async () => {
    const sql = sqlSequence([], [rawLead], [{ id: "7" }], []);
    const submit = vi.fn().mockResolvedValue({ kind: "unknown", status: 502 });

    const summary = await drainHubSpotDeliveries({
      sql,
      config: { portalId: "123", formId: "abc" },
      submit,
      createLeaseId: () => "a7b69214-6015-47e7-a335-ce48062fe7a4",
    });

    expect(summary.reconciliation).toBe(1);
    expect(summary.retry).toBe(0);
    const finalizeValues = (sql as unknown as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(finalizeValues).toContain("reconciliation");
    expect(finalizeValues).toContain("unknown_provider_outcome");
  });

  it("is inert when the HubSpot form is not configured", async () => {
    await expect(drainHubSpotDeliveries({ config: null })).resolves.toEqual({
      status: "disabled",
      claimed: 0,
      delivered: 0,
      retry: 0,
      reconciliation: 0,
      rejected: 0,
      expiredLeases: 0,
    });
  });
});
