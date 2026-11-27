import { isBillingOrigin } from "@/lib/billing/request-origin";
import { NextRequest, NextResponse } from "next/server";
import { getBillingRuntime } from "@/lib/billing/runtime";
import { createInvitationSession } from "@/lib/billing/tokens";
import { hashToken } from "@/lib/billing/tokens";

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const { config, store } = getBillingRuntime();
  if (!isBillingOrigin(request, config.BILLING_BASE_URL)) return new NextResponse("Invalid origin", { status: 403 });
  try { await store.enforceRateLimit("invitation-auth", hashToken(token), 10, 900); }
  catch { return new NextResponse("Too many attempts", { status: 429 }); }
  const invitation = await store.authenticateInvitation(token, email);
  if (!invitation) return new NextResponse("Invitation or email did not match", { status: 403 });
  const response = NextResponse.redirect(new URL(`/pay/${encodeURIComponent(token)}`, config.BILLING_BASE_URL), 303);
  response.cookies.set("billing_invitation", createInvitationSession(invitation.id, invitation.expiresAt, config.BILLING_SESSION_SECRET), {
    httpOnly: true, secure: config.BILLING_BASE_URL.startsWith("https://"), sameSite: "strict", path: "/", expires: invitation.expiresAt,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
