import type { HubSpotDeliveryLead } from "@/lib/leads/delivery-store";

export type HubSpotConfig = {
  portalId: string;
  formId: string;
};

export type HubSpotSubmissionResult =
  | { kind: "delivered"; status: number }
  | { kind: "retry"; status: number; retryAfterMs: number }
  | { kind: "rejected"; status: number }
  | { kind: "unknown"; status: number | null };

type Fetcher = typeof fetch;

export function getHubSpotConfig(
  env: Record<string, string | undefined> = process.env,
): HubSpotConfig | null {
  const portalId = env.HUBSPOT_PORTAL_ID?.trim();
  const formId = env.HUBSPOT_FORM_ID?.trim();
  if (!portalId || !formId) return null;
  return { portalId, formId };
}

function splitName(name: string) {
  const [firstName = "", ...lastName] = name.trim().split(/\s+/);
  return { firstName, lastName: lastName.join(" ") };
}

function sourceLabel(origin: HubSpotDeliveryLead["origin"]) {
  return origin === "homepage" ? "Homepage project brief" : "/start project enquiry";
}

export function buildHubSpotMessage(lead: HubSpotDeliveryLead) {
  return [
    `Origin: ${sourceLabel(lead.origin)}`,
    `Submission reference: ${lead.submissionId}`,
    "",
    "Project need:",
    lead.projectNeed,
    "",
    `UTM source: ${lead.utmSource ?? "Not provided"}`,
    `UTM medium: ${lead.utmMedium ?? "Not provided"}`,
    `UTM campaign: ${lead.utmCampaign ?? "Not provided"}`,
  ].join("\n");
}

export function buildHubSpotPayload(lead: HubSpotDeliveryLead) {
  const { firstName, lastName } = splitName(lead.name);
  const isHomepage = lead.origin === "homepage";
  return {
    submittedAt: String(lead.createdAt.getTime()),
    fields: [
      { name: "email", value: lead.email },
      { name: "firstname", value: firstName },
      { name: "lastname", value: lastName },
      { name: "message", value: buildHubSpotMessage(lead) },
    ],
    context: {
      pageUri: isHomepage
        ? "https://noelyaxley.com/"
        : "https://noelyaxley.com/start",
      pageName: isHomepage
        ? "Noel Yaxley Studio"
        : "Start a website or software project | Noel Yaxley",
    },
  };
}

function parseRetryAfter(response: Response, attemptCount: number) {
  const value = response.headers.get("retry-after");
  if (value) {
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(24 * 60 * 60_000, Math.max(1_000, seconds * 1_000));
    }
    const date = Date.parse(value);
    if (Number.isFinite(date)) {
      return Math.min(24 * 60 * 60_000, Math.max(1_000, date - Date.now()));
    }
  }
  return Math.min(24 * 60 * 60_000, 30_000 * 2 ** Math.min(attemptCount - 1, 8));
}

export async function submitHubSpotForm(
  lead: HubSpotDeliveryLead,
  config: HubSpotConfig,
  fetcher: Fetcher = fetch,
): Promise<HubSpotSubmissionResult> {
  const url = `https://api.hsforms.com/submissions/v3/integration/submit/${encodeURIComponent(config.portalId)}/${encodeURIComponent(config.formId)}`;
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildHubSpotPayload(lead)),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { kind: "unknown", status: null };
  }

  if (response.ok) return { kind: "delivered", status: response.status };
  if (response.status === 425 || response.status === 429) {
    return {
      kind: "retry",
      status: response.status,
      retryAfterMs: parseRetryAfter(response, lead.attemptCount),
    };
  }
  if (response.status === 408 || response.status >= 500) {
    return { kind: "unknown", status: response.status };
  }
  return { kind: "rejected", status: response.status };
}
