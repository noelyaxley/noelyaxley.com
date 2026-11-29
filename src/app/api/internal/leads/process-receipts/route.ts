import { handleScheduledBriefReceiptDelivery } from "@/lib/leads/receipt-scheduled-route";

export const runtime = "nodejs";

export function GET(request: Request) {
  return handleScheduledBriefReceiptDelivery(request);
}
