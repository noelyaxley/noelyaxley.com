import type { Sql } from "postgres";
import { describe, expect, it, vi } from "vitest";
import { drainBriefReceiptDeliveries } from "@/lib/leads/receipt-delivery";

const rawReceipt = {
  id: "3",
  submission_id: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  to_email: "ada@example.com",
  reply_to_email: "noel@upscalepm.com.au",
  from_email: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
  subject: "Your project brief copy",
  text_body: "A plain-text project brief.",
  idempotency_key: "brief-receipt-v1/49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  attempt_count: 1,
  first_attempt_at: new Date("2026-11-29T00:00:00.000Z"),
};

function sqlSequence(...results: unknown[]) {
  return vi.fn().mockImplementation(() => Promise.resolve(results.shift())) as unknown as Sql;
}

const config = {
  apiKey: "re_test",
  fromEmail: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
};

describe("drainBriefReceiptDeliveries", () => {
  it("claims and finalizes an accepted receipt", async () => {
    const sql = sqlSequence([], [rawReceipt], [{ id: "3" }], []);
    const submit = vi.fn().mockResolvedValue({
      kind: "delivered",
      status: 200,
      providerMessageId: "email_123",
    });
    const now = vi.fn(() => new Date("2026-11-29T00:01:00.000Z"));

    await expect(drainBriefReceiptDeliveries({
      sql,
      config,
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
    expect(claimSql).toContain("delivery_state = 'pending' OR first_attempt_at >");
    const finalizeValues = (sql as unknown as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(finalizeValues).toContain("email_123");
  });

  it("retries an unknown outcome inside Resend's idempotency window", async () => {
    const sql = sqlSequence([], [rawReceipt], [{ id: "3" }], []);
    const submit = vi.fn().mockResolvedValue({
      kind: "unknown",
      status: null,
      resultCode: "network_outcome_unknown",
    });

    const summary = await drainBriefReceiptDeliveries({
      sql,
      config,
      submit,
      now: () => new Date("2026-11-29T00:01:00.000Z"),
      createLeaseId: () => "a7b69214-6015-47e7-a335-ce48062fe7a4",
    });

    expect(summary.retry).toBe(1);
    expect(summary.reconciliation).toBe(0);
    const finalizeValues = (sql as unknown as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(finalizeValues).toContain("retry");
    expect(finalizeValues).toContain("network_outcome_unknown");
  });

  it("parks a 2xx response without a provider id for reconciliation", async () => {
    const sql = sqlSequence([], [rawReceipt], [{ id: "3" }], []);
    const submit = vi.fn().mockResolvedValue({
      kind: "reconciliation",
      status: 200,
      resultCode: "accepted_without_provider_id",
    });

    const summary = await drainBriefReceiptDeliveries({
      sql,
      config,
      submit,
      now: () => new Date("2026-11-29T00:01:00.000Z"),
      createLeaseId: () => "a7b69214-6015-47e7-a335-ce48062fe7a4",
    });

    expect(summary.reconciliation).toBe(1);
    const finalizeValues = (sql as unknown as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(finalizeValues).toContain("reconciliation");
    expect(finalizeValues).toContain("accepted_without_provider_id");
  });

  it("is inert when Resend is not configured", async () => {
    await expect(drainBriefReceiptDeliveries({ config: null })).resolves.toEqual({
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
