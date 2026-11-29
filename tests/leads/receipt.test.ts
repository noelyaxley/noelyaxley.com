import { describe, expect, it, vi } from "vitest";
import { buildBriefReceiptText } from "@/lib/leads/receipt-content";
import {
  getBriefReceiptConfig,
  submitBriefReceipt,
} from "@/lib/leads/receipt";
import type { BriefReceiptDelivery } from "@/lib/leads/receipt-delivery-store";

const receipt: BriefReceiptDelivery = {
  id: "3",
  submissionId: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  toEmail: "ada@example.com",
  replyToEmail: "noel@upscalepm.com.au",
  fromEmail: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
  subject: "Your project brief copy",
  textBody: "A plain-text project brief.",
  idempotencyKey: "brief-receipt-v1/49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  attemptCount: 1,
  firstAttemptAt: new Date("2026-11-29T00:00:00.000Z"),
};

const config = {
  apiKey: "re_test",
  fromEmail: "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
};

describe("brief receipt transport", () => {
  it("builds a concise plain-text copy and removes unsafe control characters", () => {
    const text = buildBriefReceiptText({
      name: "Ada\r\nBcc: other@example.com",
      projectNeed: "PROJECT BRIEF\r\n\u0000Build a portal.",
      submissionId: receipt.submissionId,
    });
    expect(text).toContain("Hi Ada Bcc: other@example.com,");
    expect(text).toContain("Thanks for sending your brief. I’ve included a copy below.");
    expect(text).toContain("PROJECT BRIEF\nBuild a portal.");
    expect(text).not.toContain("--- Project brief ---");
    expect(text).not.toContain("\u0000");
  });

  it("requires both Resend settings and rejects a header-breaking sender", () => {
    expect(getBriefReceiptConfig({})).toBeNull();
    expect(getBriefReceiptConfig({
      RESEND_API_KEY: "re_test",
      BRIEF_RECEIPT_FROM_EMAIL: "Sender <sender@example.com>\r\nBcc: x@example.com",
    })).toBeNull();
    expect(getBriefReceiptConfig({
      RESEND_API_KEY: "re_test",
      BRIEF_RECEIPT_FROM_EMAIL: config.fromEmail,
    })).toEqual(config);
  });

  it("sends only text to the queued recipient with reply-to and a stable key", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ id: "email_123" }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));

    await expect(submitBriefReceipt(receipt, config, fetcher)).resolves.toEqual({
      kind: "delivered",
      status: 200,
      providerMessageId: "email_123",
    });

    const [, request] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(request.headers).toMatchObject({
      Authorization: "Bearer re_test",
      "Idempotency-Key": receipt.idempotencyKey,
    });
    const payload = JSON.parse(String(request.body));
    expect(payload).toEqual({
      from: receipt.fromEmail,
      to: [receipt.toEmail],
      reply_to: receipt.replyToEmail,
      subject: receipt.subject,
      text: receipt.textBody,
    });
    expect(payload).not.toHaveProperty("html");
    expect(payload).not.toHaveProperty("cc");
    expect(payload).not.toHaveProperty("bcc");
  });

  it("parks a 2xx response without a provider id for reconciliation", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    await expect(submitBriefReceipt(receipt, config, fetcher)).resolves.toEqual({
      kind: "reconciliation",
      status: 200,
      resultCode: "accepted_without_provider_id",
    });
  });

  it("classifies an idempotent request already in progress as retryable", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ name: "concurrent_idempotent_requests" }),
      { status: 409, headers: { "content-type": "application/json" } },
    ));
    await expect(submitBriefReceipt(receipt, config, fetcher)).resolves.toMatchObject({
      kind: "retry",
      status: 409,
      resultCode: "idempotent_request_in_progress",
    });
  });

  it("marks a network failure as an unknown provider outcome", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("network unavailable"));
    await expect(submitBriefReceipt(receipt, config, fetcher)).resolves.toEqual({
      kind: "unknown",
      status: null,
      resultCode: "network_outcome_unknown",
    });
  });
});
