import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function createInvitationSession(invitationId: string, expiresAt: Date, secret: string): string {
  const body = Buffer.from(JSON.stringify({ invitationId, expiresAt: expiresAt.toISOString() })).toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifyInvitationSession(value: string | undefined, secret: string): { invitationId: string } | null {
  if (!value) return null;
  const [body, supplied] = value.split(".");
  if (!body || !supplied) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  const actual = Buffer.from(supplied, "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { invitationId: string; expiresAt: string };
    if (new Date(parsed.expiresAt) <= new Date()) return null;
    return { invitationId: parsed.invitationId };
  } catch {
    return null;
  }
}
