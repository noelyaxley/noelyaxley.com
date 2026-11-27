import { isBillingOrigin } from "@/lib/billing/request-origin";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getBillingRuntime } from "@/lib/billing/runtime";
import { verifyInvitationSession } from "@/lib/billing/tokens";

const schema = z.object({ decision: z.enum(["ACCEPTED", "CHANGES_REQUIRED"]), note: z.string().max(2000).optional() });
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { config, store, service } = getBillingRuntime();
  if (!isBillingOrigin(request, config.BILLING_BASE_URL)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const invitation = await store.getInvitation(token);
  const session = verifyInvitationSession((await cookies()).get("billing_invitation")?.value, config.BILLING_SESSION_SECRET);
  if (!invitation || !session || session.invitationId !== String(invitation.id) || invitation.purpose !== "ACCEPTANCE") return NextResponse.json({ error: "Not authorised" }, { status: 403 });
  try { await store.enforceRateLimit("acceptance", session.invitationId, 8, 600); }
  catch { return NextResponse.json({ error: "Too many requests; try again later" }, { status: 429 }); }
  try {
    const body = schema.parse(await request.json());
    if (body.decision === "CHANGES_REQUIRED" && !body.note?.trim()) return NextResponse.json({ error: "Identify the acceptance criterion that needs changes" }, { status: 400 });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000).toISOString();
    const result = await service.acceptCompletion({ token, invitationId: session.invitationId, email: String(invitation.client_email), ...body, expiresAt });
    return NextResponse.json(result.paymentUrl ? result : { message: "Changes required has been recorded. No completion payment was unlocked." });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Decision could not be recorded" }, { status: 409 }); }
}
