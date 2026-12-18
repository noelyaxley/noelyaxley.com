import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { leadSubmissionSchema } from "@/lib/leads/schema";
import { buildHubSpotMessage } from "@/lib/leads/hubspot";
import {
  SYSTEM_GUIDE_CAMPAIGN,
  SYSTEM_GUIDE_PATH,
  SYSTEM_GUIDE_SEQUENCE,
  SYSTEM_GUIDE_SEQUENCE_STATUS,
  SYSTEM_GUIDE_STEPS,
  SYSTEM_GUIDE_SYSTEM,
  SYSTEM_GUIDE_URL,
  buildSystemGuideEmailText,
} from "@/lib/system-guide";

describe("idea-to-working-project lead magnet", () => {
  it("email 1 repeats the three-minute path in order, with the fee line", () => {
    const text = buildSystemGuideEmailText({ name: "Sam\nInjected" });
    expect(text.startsWith("Hi Sam Injected,")).toBe(true);
    let cursor = 0;
    for (const step of SYSTEM_GUIDE_STEPS) {
      const at = text.indexOf(step.title, cursor);
      expect(at, step.id).toBeGreaterThan(cursor);
      cursor = at;
    }
    for (const part of SYSTEM_GUIDE_SYSTEM) expect(text).toContain(`${part.title}: ${part.body}`);
    expect(text).toContain("The fee is for that system, already set up, applied to your problem");
    expect(text).toContain(SYSTEM_GUIDE_URL);
  });

  it("the later emails have one link each, use the shared name placeholder and end on the day-19 ask", () => {
    expect(SYSTEM_GUIDE_SEQUENCE_STATUS).toBe("scheduled-sending-off-by-default");
    for (const email of SYSTEM_GUIDE_SEQUENCE) {
      expect(email.body.startsWith("Hi {{firstName}},\n\n"), email.id).toBe(true);
      expect(email.body.match(/\{\{\w+\}\}/g), email.id).toEqual(["{{firstName}}"]);
    }
    expect(SYSTEM_GUIDE_SEQUENCE.map((email) => email.dayOffset)).toEqual([3, 7, 12, 19]);
    for (const email of SYSTEM_GUIDE_SEQUENCE) {
      expect(email.subject.length).toBeGreaterThan(0);
      const links = new Set(email.body.match(/https?:\/\/\S+/g) ?? []);
      expect([...links], email.id).toEqual([email.link]);
    }
    expect(SYSTEM_GUIDE_SEQUENCE.at(-1)?.link).toBe(`${SYSTEM_GUIDE_URL}#brief`);
  });

  it("uses none of the stale proof screenshots", () => {
    for (const file of ["src/lib/system-guide.ts", "src/app/work/idea-to-working-project/page.tsx"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/turnz-web\.webp|turnz-mobile\.webp|agelab-web\.webp/);
    }
  });

  it("is in the sitemap and linked from /work", () => {
    expect(sitemap().map((entry) => entry.url)).toContain(`https://noelyaxley.com${SYSTEM_GUIDE_PATH}`);
    expect(readFileSync("src/app/work/page.tsx", "utf8")).toContain(`href="${SYSTEM_GUIDE_PATH}"`);
  });

  it("captures through the existing enquiry path with a separable campaign", () => {
    expect(readFileSync("src/app/work/idea-to-working-project/page.tsx", "utf8")).toContain(
      "<StartLeadForm campaign={SYSTEM_GUIDE_CAMPAIGN} leadMagnet={SYSTEM_GUIDE_LEAD_MAGNET} />",
    );
    const parsed = leadSubmissionSchema.parse({
      submissionId: "8f14e45f-ceea-4c6a-9e0b-2f1c3f1a7a11",
      origin: "start",
      name: "Sam",
      email: "sam@example.com",
      projectNeed: "Bookings are retyped into the job sheet every morning.",
      utmCampaign: SYSTEM_GUIDE_CAMPAIGN,
    });
    expect(parsed.utmCampaign).toBe("system-guide");
    // The HubSpot note (built locally, never sent in tests) carries the campaign.
    const message = buildHubSpotMessage({
      id: "lead-1",
      submissionId: parsed.submissionId,
      origin: parsed.origin,
      name: parsed.name,
      email: parsed.email,
      projectNeed: parsed.projectNeed,
      utmSource: null,
      utmMedium: null,
      utmCampaign: parsed.utmCampaign ?? null,
      createdAt: new Date("2026-12-09T00:00:00Z"),
      attemptCount: 0,
    });
    expect(message).toContain("UTM campaign: system-guide");
  });
});
