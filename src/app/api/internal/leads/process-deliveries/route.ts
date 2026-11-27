import { handleScheduledLeadDelivery } from "@/lib/leads/scheduled-route";

export const runtime = "nodejs";

export function GET(request: Request) {
  return handleScheduledLeadDelivery(request);
}
