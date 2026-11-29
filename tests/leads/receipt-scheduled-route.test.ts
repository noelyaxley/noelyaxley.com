import { afterEach, describe, expect, it, vi } from "vitest";
import { handleScheduledBriefReceiptDelivery } from "@/lib/leads/receipt-scheduled-route";

const originalSecret = process.env.CRON_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe("scheduled brief receipt delivery route", () => {
  it("authenticates before checking configuration or draining", async () => {
    delete process.env.CRON_SECRET;
    const isConfigured = vi.fn();
    const drain = vi.fn();
    const response = await handleScheduledBriefReceiptDelivery(
      new Request("https://noelyaxley.com/api/internal/leads/process-receipts"),
      { isConfigured, drain },
    );
    expect(response.status).toBe(401);
    expect(isConfigured).not.toHaveBeenCalled();
    expect(drain).not.toHaveBeenCalled();
  });

  it("leaves queued receipts untouched when Resend is not configured", async () => {
    process.env.CRON_SECRET = "x".repeat(32);
    const drain = vi.fn();
    const response = await handleScheduledBriefReceiptDelivery(
      new Request("https://noelyaxley.com/api/internal/leads/process-receipts", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
      { isConfigured: () => false, drain },
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "disabled", claimed: 0 });
    expect(drain).not.toHaveBeenCalled();
  });
});
