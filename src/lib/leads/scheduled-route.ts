import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { drainHubSpotDeliveries } from "@/lib/leads/delivery";
import { getHubSpotConfig } from "@/lib/leads/hubspot";

type ScheduledLeadDependencies = {
  isConfigured(): boolean;
  drain(): ReturnType<typeof drainHubSpotDeliveries>;
};

const dependencies: ScheduledLeadDependencies = {
  isConfigured: () => getHubSpotConfig() !== null,
  drain: drainHubSpotDeliveries,
};

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function handleScheduledLeadDelivery(
  request: Request,
  runtimeDependencies: ScheduledLeadDependencies = dependencies,
) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!runtimeDependencies.isConfigured()) {
    return NextResponse.json({
      status: "disabled",
      claimed: 0,
      delivered: 0,
      retry: 0,
      reconciliation: 0,
      rejected: 0,
      expiredLeases: 0,
    });
  }

  try {
    return NextResponse.json(await runtimeDependencies.drain());
  } catch {
    console.error("Scheduled HubSpot lead drain failed.");
    return NextResponse.json({ status: "failed" }, { status: 500 });
  }
}
