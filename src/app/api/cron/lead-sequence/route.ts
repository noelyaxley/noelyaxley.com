import { handleLeadSequenceCron } from "@/lib/lead-sequence/cron";

export const runtime = "nodejs";

export function GET(request: Request) {
  return handleLeadSequenceCron(request);
}
