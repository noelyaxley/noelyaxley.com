import { describe, expect, it } from "vitest";
import { leadSubmissionSchema } from "@/lib/leads/schema";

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
});
