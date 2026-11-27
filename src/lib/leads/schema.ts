import { z } from "zod";

const optionalAttribution = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(100).optional(),
);

export const leadSubmissionSchema = z
  .object({
    submissionId: z.string().uuid(),
    origin: z.enum(["start", "homepage"]).default("start"),
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    projectNeed: z.string().trim().min(10).max(2_000),
    company: z.string().max(200).optional().default(""),
    utmSource: optionalAttribution,
    utmMedium: optionalAttribution,
    utmCampaign: optionalAttribution,
  })
  .strict();

export type LeadSubmission = z.infer<typeof leadSubmissionSchema>;
