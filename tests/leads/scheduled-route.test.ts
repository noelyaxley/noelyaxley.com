import { afterEach, describe, expect, it, vi } from "vitest";
import { handleScheduledLeadDelivery } from "@/lib/leads/scheduled-route";

const originalSecret = process.env.CRON_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe("scheduled HubSpot delivery route", () => {
  it("authenticates before checking configuration or draining", async () => {
    delete process.env.CRON_SECRET;
    const isConfigured = vi.fn();
    const drain = vi.fn();
    const response = await handleScheduledLeadDelivery(
      new Request("https://noelyaxley.com/api/internal/leads/process-deliveries"),
      { isConfigured, drain },
    );
    expect(response.status).toBe(401);
    expect(isConfigured).not.toHaveBeenCalled();
    expect(drain).not.toHaveBeenCalled();
  });

  it("returns an inert success when the form is not configured", async () => {
    process.env.CRON_SECRET = "x".repeat(32);
    const drain = vi.fn();
    const response = await handleScheduledLeadDelivery(
      new Request("https://noelyaxley.com/api/internal/leads/process-deliveries", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
      { isConfigured: () => false, drain },
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "disabled", claimed: 0 });
    expect(drain).not.toHaveBeenCalled();
  });
});
