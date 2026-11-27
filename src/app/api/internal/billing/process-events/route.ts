import { handleScheduledBillingRequest } from "@/lib/billing/scheduled-route";

export function GET(request: Request) {
  return handleScheduledBillingRequest(request);
}

export function POST(request: Request) {
  return handleScheduledBillingRequest(request);
}
