import { after } from "next/server";
import { createSystemGuideCapture } from "@/lib/lead-sequence/system-guide";
import { drainHubSpotDeliveries } from "@/lib/leads/delivery";
import { createLeadPostHandler } from "@/lib/leads/handler";
import { BoundedRateLimiter } from "@/lib/leads/rate-limit";
import { drainBriefReceiptDeliveries } from "@/lib/leads/receipt-delivery";
import { storeLead } from "@/lib/leads/store";

export const runtime = "nodejs";

const limiter = new BoundedRateLimiter();
const captureSystemGuideLead = createSystemGuideCapture();

function scheduleDelivery() {
  after(async () => {
    const [hubSpot, receipt] = await Promise.allSettled([
      drainHubSpotDeliveries({ limit: 1 }),
      drainBriefReceiptDeliveries({ limit: 1 }),
    ]);
    if (hubSpot.status === "rejected") {
      // The accepted enquiry remains durably queued for the protected cron.
      console.error("Immediate HubSpot lead drain failed.");
    }
    if (receipt.status === "rejected") {
      // The accepted receipt remains durably queued for its protected cron.
      console.error("Immediate project brief receipt drain failed.");
    }
  });
}

export const POST = createLeadPostHandler({
  limiter,
  store: storeLead,
  scheduleDelivery,
  // Email 1 and the HubSpot capture for the system-guide page; best effort, never blocks the enquiry.
  afterStored: (lead) => after(() => captureSystemGuideLead(lead)),
});
