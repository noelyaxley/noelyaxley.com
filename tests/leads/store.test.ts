import type { Sql } from "postgres";
import { describe, expect, it, vi } from "vitest";
import { storeLead } from "@/lib/leads/store";

const lead = {
  submissionId: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  origin: "start" as const,
  name: "Noel",
  email: "hello@example.com",
  projectNeed: "Build a clearer customer enquiry path.",
  utmSource: "google",
  utmMedium: "cpc",
  utmCampaign: "studio",
};

describe("storeLead", () => {
  it("reports a created row", async () => {
    const sql = vi.fn().mockResolvedValue([{ id: 1 }]) as unknown as Sql;
    await expect(storeLead(lead, sql)).resolves.toBe("created");
    expect(sql).toHaveBeenCalledOnce();
  });

  it("treats an idempotency conflict as a successful duplicate", async () => {
    const sql = vi.fn().mockResolvedValue([]) as unknown as Sql;
    await expect(storeLead(lead, sql)).resolves.toBe("duplicate");
  });
});
