import type { BriefReceiptDelivery } from "@/lib/leads/receipt-delivery-store";

export type BriefReceiptConfig = {
  apiKey: string;
  fromEmail: string;
};

export type BriefReceiptSubmissionResult =
  | { kind: "delivered"; status: number; providerMessageId: string }
  | { kind: "retry"; status: number; retryAfterMs: number; resultCode: string }
  | { kind: "rejected"; status: number; resultCode: string }
  | { kind: "reconciliation"; status: number; resultCode: string }
  | { kind: "unknown"; status: null; resultCode: string };

type Fetcher = typeof fetch;

export function getBriefReceiptConfig(
  env: Record<string, string | undefined> = process.env,
): BriefReceiptConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const fromEmail = env.BRIEF_RECEIPT_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail || /[\r\n]/.test(fromEmail)) return null;
  return { apiKey, fromEmail };
}

function parseRetryAfter(response: Response, attemptCount: number) {
  const value = response.headers.get("retry-after");
  if (value) {
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(60 * 60_000, Math.max(1_000, seconds * 1_000));
    }
    const date = Date.parse(value);
    if (Number.isFinite(date)) {
      return Math.min(60 * 60_000, Math.max(1_000, date - Date.now()));
    }
  }
  return Math.min(60 * 60_000, 30_000 * 2 ** Math.min(attemptCount - 1, 7));
}

async function readJsonObject(response: Response) {
  try {
    const value = await response.json();
    return value && typeof value === "object"
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function submitBriefReceipt(
  receipt: BriefReceiptDelivery,
  config: BriefReceiptConfig,
  fetcher: Fetcher = fetch,
): Promise<BriefReceiptSubmissionResult> {
  let response: Response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": receipt.idempotencyKey,
      },
      body: JSON.stringify({
        from: receipt.fromEmail,
        to: [receipt.toEmail],
        reply_to: receipt.replyToEmail,
        subject: receipt.subject,
        text: receipt.textBody,
      }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { kind: "unknown", status: null, resultCode: "network_outcome_unknown" };
  }

  const body = await readJsonObject(response);
  if (response.ok) {
    if (typeof body?.id !== "string" || !body.id.trim()) {
      return {
        kind: "reconciliation",
        status: response.status,
        resultCode: "accepted_without_provider_id",
      };
    }
    return {
      kind: "delivered",
      status: response.status,
      providerMessageId: body.id,
    };
  }

  const providerCode = typeof body?.name === "string"
    ? body.name
    : typeof body?.code === "string"
      ? body.code
      : null;
  const retryableConflict = response.status === 409
    && providerCode === "concurrent_idempotent_requests";
  if (
    response.status === 408
    || response.status === 425
    || response.status === 429
    || response.status >= 500
    || retryableConflict
  ) {
    return {
      kind: "retry",
      status: response.status,
      retryAfterMs: parseRetryAfter(response, receipt.attemptCount),
      resultCode: retryableConflict ? "idempotent_request_in_progress" : "transient_rejection",
    };
  }

  return {
    kind: "rejected",
    status: response.status,
    resultCode: providerCode === "invalid_idempotent_request"
      ? "idempotency_payload_mismatch"
      : "permanent_rejection",
  };
}
