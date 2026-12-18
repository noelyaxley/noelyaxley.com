import { BoundedRateLimiter, requestFingerprint } from "@/lib/leads/rate-limit";
import { appendCallbackPreference, leadSubmissionSchema } from "@/lib/leads/schema";
import { storeLead } from "@/lib/leads/store";
import type { StoredLeadForSequence } from "@/lib/lead-sequence/system-guide";

const MAX_BODY_BYTES = 12_000;

export type LeadHandlerDependencies = {
  limiter: Pick<BoundedRateLimiter, "consume">;
  store: typeof storeLead;
  scheduleDelivery?: () => void;
  /** Runs after a successful store; it can never change the response. */
  afterStored?: (lead: StoredLeadForSequence) => void;
};

function json(body: object, status: number, headers?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

async function readBoundedJson(request: Request) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return { ok: false as const, status: 413 };
  }

  const body = await request.text();
  if (Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) {
    return { ok: false as const, status: 413 };
  }

  try {
    return { ok: true as const, value: JSON.parse(body) as unknown };
  } catch {
    return { ok: false as const, status: 400 };
  }
}

export function createLeadPostHandler(dependencies: LeadHandlerDependencies) {
  return async function handleLeadPost(request: Request) {
    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) {
      return json(
        { ok: false, error: "Please check the form and try again." },
        parsedBody.status,
      );
    }

    const parsed = leadSubmissionSchema.safeParse(parsedBody.value);
    if (!parsed.success) {
      return json({ ok: false, error: "Please check the form and try again." }, 400);
    }

    // Make the honeypot look successful without retaining or processing its data.
    if (parsed.data.company.trim()) return json({ ok: true }, 200);

    const rateLimit = dependencies.limiter.consume(requestFingerprint(request));
    if (!rateLimit.allowed) {
      return json(
        { ok: false, error: "Too many attempts. Please wait and try again." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) },
      );
    }

    const lead = {
      submissionId: parsed.data.submissionId,
      origin: parsed.data.origin,
      name: parsed.data.name,
      email: parsed.data.email,
      projectNeed: appendCallbackPreference(
        parsed.data.projectNeed,
        parsed.data.callbackDate && parsed.data.callbackTime && parsed.data.callbackPhone
          ? {
              callbackDate: parsed.data.callbackDate,
              callbackTime: parsed.data.callbackTime,
              callbackPhone: parsed.data.callbackPhone,
            }
          : undefined,
      ),
      utmSource: parsed.data.utmSource,
      utmMedium: parsed.data.utmMedium,
      utmCampaign: parsed.data.utmCampaign,
    };

    try {
      await dependencies.store(lead);
      dependencies.scheduleDelivery?.();
    } catch {
      return json(
        {
          ok: false,
          error: "Your enquiry could not be saved right now. Please try again shortly.",
        },
        503,
        { "Retry-After": "30" },
      );
    }

    try {
      dependencies.afterStored?.({
        submissionId: lead.submissionId,
        name: lead.name,
        email: lead.email,
        leadMagnet: parsed.data.leadMagnet,
        marketingConsent: parsed.data.marketingConsent === true,
      });
    } catch {
      console.error("Lead follow-up scheduling failed.");
    }
    return json({ ok: true }, 200);
  };
}
