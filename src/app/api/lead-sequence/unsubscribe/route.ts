import { handleUnsubscribeGet, handleUnsubscribePost } from "@/lib/lead-sequence/unsubscribe";

export const runtime = "nodejs";

export function GET(request: Request) {
  return handleUnsubscribeGet(request);
}

export function POST(request: Request) {
  return handleUnsubscribePost(request);
}
