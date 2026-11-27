import { after } from "next/server";
import { drainHubSpotDeliveries } from "@/lib/leads/delivery";
import { createLeadPostHandler } from "@/lib/leads/handler";
import { BoundedRateLimiter } from "@/lib/leads/rate-limit";
import { storeLead } from "@/lib/leads/store";

export const runtime = "nodejs";

const limiter = new BoundedRateLimiter();

function scheduleDelivery() {
  after(async () => {
    try {
      await drainHubSpotDeliveries({ limit: 1 });
    } catch {
      // The accepted enquiry remains durably queued for the protected cron.
      console.error("Immediate HubSpot lead drain failed.");
    }
  });
}

export const POST = createLeadPostHandler({
  limiter,
  store: storeLead,
  scheduleDelivery,
});
