import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { drainBriefReceiptDeliveries } from "@/lib/leads/receipt-delivery";
import { getBriefReceiptConfig } from "@/lib/leads/receipt";

type ScheduledReceiptDependencies = {
  isConfigured(): boolean;
  drain(): ReturnType<typeof drainBriefReceiptDeliveries>;
};

const dependencies: ScheduledReceiptDependencies = {
  isConfigured: () => getBriefReceiptConfig() !== null,
  drain: drainBriefReceiptDeliveries,
};

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function handleScheduledBriefReceiptDelivery(
  request: Request,
  runtimeDependencies: ScheduledReceiptDependencies = dependencies,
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
    console.error("Scheduled project brief receipt drain failed.");
    return NextResponse.json({ status: "failed" }, { status: 500 });
  }
}
