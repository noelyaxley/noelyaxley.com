import { describe, expect, it } from "vitest";
import {
  appendCallbackPreference,
  callbackPreferenceSuffix,
  isFutureSydneyCallback,
  leadSubmissionSchema,
  MAX_PROJECT_NEED_LENGTH,
} from "@/lib/leads/schema";

const valid = {
  submissionId: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  origin: "start",
  name: "  Noel  ",
  email: "HELLO@example.com ",
  projectNeed: "Build a clearer customer enquiry path.",
  company: "",
};

describe("leadSubmissionSchema", () => {
  it("normalises accepted lead details", () => {
    const parsed = leadSubmissionSchema.parse(valid);
    expect(parsed.name).toBe("Noel");
    expect(parsed.email).toBe("hello@example.com");
  });

  it("rejects unknown fields and overlong attribution", () => {
    expect(
      leadSubmissionSchema.safeParse({ ...valid, clickId: "not-retained" }).success,
    ).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({ ...valid, utmSource: "x".repeat(101) }).success,
    ).toBe(false);
  });

  it("enforces project need bounds", () => {
    expect(leadSubmissionSchema.safeParse({ ...valid, projectNeed: "short" }).success).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({ ...valid, projectNeed: "x".repeat(2_001) }).success,
    ).toBe(false);
  });

  it("accepts only the two owned enquiry surfaces", () => {
    expect(leadSubmissionSchema.safeParse({ ...valid, origin: "homepage" }).success).toBe(true);
    expect(leadSubmissionSchema.safeParse({ ...valid, origin: "partner-site" }).success).toBe(false);
  });

  it("defaults an omitted origin to start for already-open landing pages", () => {
    const legacySubmission: Partial<typeof valid> = { ...valid };
    delete legacySubmission.origin;
    expect(leadSubmissionSchema.parse(legacySubmission).origin).toBe("start");
  });

  it("accepts a complete future homepage callback request", () => {
    const parsed = leadSubmissionSchema.parse({
      ...valid,
      origin: "homepage",
      callbackDate: "2099-05-01",
      callbackTime: "09:30",
      callbackPhone: " 0412 345 678 ",
    });
    expect(parsed.callbackPhone).toBe("0412 345 678");
    expect(callbackPreferenceSuffix({
      callbackDate: "2099-05-01",
      callbackTime: "09:30",
      callbackPhone: "0412 345 678",
    })).toBe(
      "\n\nPreferred callback (Australia/Sydney):\nDate: 2099-05-01\nTime: 09:30\nPhone: 0412 345 678",
    );
  });

  it("requires all callback details together and only from the homepage", () => {
    expect(leadSubmissionSchema.safeParse({
      ...valid, origin: "homepage", callbackDate: "2099-05-01",
      callbackTime: "09:30", callbackPhone: "no phone",
    }).success).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({
        ...valid,
        origin: "homepage",
        callbackDate: "2099-05-01",
        callbackTime: "09:30",
      }).success,
    ).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({
        ...valid,
        callbackDate: "2099-05-01",
        callbackTime: "09:30",
        callbackPhone: "0412 345 678",
      }).success,
    ).toBe(false);
  });

  it("requires a real future date and a half-hour callback slot", () => {
    for (const callbackDate of ["2026-02-30", "2000-01-01"]) {
      expect(
        leadSubmissionSchema.safeParse({
          ...valid,
          origin: "homepage",
          callbackDate,
          callbackTime: "09:30",
          callbackPhone: "0412 345 678",
        }).success,
      ).toBe(false);
    }
    expect(
      leadSubmissionSchema.safeParse({
        ...valid,
        origin: "homepage",
        callbackDate: "2099-05-01",
        callbackTime: "09:15",
        callbackPhone: "0412 345 678",
      }).success,
    ).toBe(false);
  });

  it("allows later slots today and rejects elapsed Sydney slots across daylight saving", () => {
    // 11:15 AEDT in Sydney on 29 November 2026.
    const daylightSavingNow = new Date("2026-11-29T00:15:00.000Z");
    expect(isFutureSydneyCallback("2026-11-29", "11:30", daylightSavingNow)).toBe(true);
    expect(isFutureSydneyCallback("2026-11-29", "11:00", daylightSavingNow)).toBe(false);
    expect(isFutureSydneyCallback("2026-11-29", "11:00", new Date("2026-11-28T23:00:00.000Z"))).toBe(true);

    // 10:15 AEST in Sydney on 1 June 2026.
    const standardTimeNow = new Date("2026-06-01T00:15:00.000Z");
    expect(isFutureSydneyCallback("2026-06-01", "10:30", standardTimeNow)).toBe(true);
    expect(isFutureSydneyCallback("2026-06-01", "10:00", standardTimeNow)).toBe(false);
  });

  it("reserves database capacity for callback details", () => {
    const callback = {
      callbackDate: "2099-05-01",
      callbackTime: "17:00" as const,
      callbackPhone: "0412 345 678",
    };
    const projectNeed = "x".repeat(MAX_PROJECT_NEED_LENGTH - callbackPreferenceSuffix(callback).length);
    expect(appendCallbackPreference(projectNeed, callback)).toHaveLength(MAX_PROJECT_NEED_LENGTH);
    expect(
      leadSubmissionSchema.safeParse({
        ...valid,
        origin: "homepage",
        projectNeed: `${projectNeed}x`,
        ...callback,
      }).success,
    ).toBe(false);
  });
});
