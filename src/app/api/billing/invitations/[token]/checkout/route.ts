import { isBillingOrigin } from "@/lib/billing/request-origin";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingRuntime } from "@/lib/billing/runtime";
import { verifyInvitationSession } from "@/lib/billing/tokens";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { config, store, service } = getBillingRuntime();
  if (!isBillingOrigin(request, config.BILLING_BASE_URL)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const invitation = await store.getInvitation(token);
  const session = verifyInvitationSession((await cookies()).get("billing_invitation")?.value, config.BILLING_SESSION_SECRET);
  if (!invitation || !session || session.invitationId !== String(invitation.id)) return NextResponse.json({ error: "Not authorised" }, { status: 403 });
  try { await store.enforceRateLimit("checkout", session.invitationId, 12, 600); }
  catch { return NextResponse.json({ error: "Too many requests; try again later" }, { status: 429 }); }
  try { return NextResponse.json(await service.createOrReuseCheckout(session.invitationId), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Checkout unavailable" }, { status: 409 }); }
}
