import { z } from "zod";

export const MAX_PROJECT_NEED_LENGTH = 2_000;

const optionalAttribution = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(100).optional(),
);

const optionalCallbackValue = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).max(50).optional(),
);

const callbackDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const callbackTime = z.enum([
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "12:00",
  "12:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
]);

type CallbackTime = z.infer<typeof callbackTime>;

type CallbackPreference = {
  callbackDate: string;
  callbackTime: CallbackTime;
  callbackPhone: string;
};

function sydneyWallClock(now: Date) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function isCalendarDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isFutureSydneyCallback(
  callbackDate: string,
  callbackTime: CallbackTime,
  now = new Date(),
) {
  const current = sydneyWallClock(now);
  return callbackDate > current.date || (callbackDate === current.date && callbackTime > current.time);
}

export function callbackPreferenceSuffix(callback: CallbackPreference) {
  return [
    "",
    "",
    "Preferred callback (Australia/Sydney):",
    `Date: ${callback.callbackDate}`,
    `Time: ${callback.callbackTime}`,
    `Phone: ${callback.callbackPhone}`,
  ].join("\n");
}

export function appendCallbackPreference(
  projectNeed: string,
  callback: CallbackPreference | undefined,
) {
  return callback ? `${projectNeed}${callbackPreferenceSuffix(callback)}` : projectNeed;
}

export const leadSubmissionSchema = z
  .object({
    submissionId: z.string().uuid(),
    origin: z.enum(["start", "homepage"]).default("start"),
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    projectNeed: z.string().trim().min(10).max(MAX_PROJECT_NEED_LENGTH),
    company: z.string().max(200).optional().default(""),
    callbackDate: optionalCallbackValue.pipe(callbackDate.optional()),
    callbackTime: optionalCallbackValue.pipe(callbackTime.optional()),
    callbackPhone: optionalCallbackValue.pipe(
      z.string().max(40).refine((phone) => phone.replace(/\D/g, "").length >= 7, {
        message: "Enter a callback number with at least seven digits.",
      }).optional(),
    ),
    utmSource: optionalAttribution,
    utmMedium: optionalAttribution,
    utmCampaign: optionalAttribution,
    /** The lead-magnet consent checkbox. Passed to HubSpot only; never stored in ad_enquiries. */
    marketingConsent: z.boolean().optional(),
    /** Which lead magnet the enquiry asked for; triggers email 1 and the HubSpot capture. Not stored in ad_enquiries. */
    leadMagnet: z.enum(["system-guide"]).optional(),
  })
  .superRefine((value, context) => {
    const callbackValues = [value.callbackDate, value.callbackTime, value.callbackPhone];
    const callbackCount = callbackValues.filter(Boolean).length;
    if (callbackCount > 0 && callbackCount < callbackValues.length) {
      context.addIssue({
        code: "custom",
        path: ["callbackDate"],
        message: "Callback date, time, and phone are required together.",
      });
      return;
    }

    if (callbackCount === 0) return;

    if (value.origin !== "homepage") {
      context.addIssue({
        code: "custom",
        path: ["callbackDate"],
        message: "Callback requests are available from the homepage only.",
      });
      return;
    }

    if (!value.callbackDate || !value.callbackTime || !value.callbackPhone) return;

    if (!isCalendarDate(value.callbackDate) || !isFutureSydneyCallback(value.callbackDate, value.callbackTime)) {
      context.addIssue({
        code: "custom",
        path: ["callbackDate"],
        message: "Callback time must be in the future in Australia/Sydney.",
      });
      return;
    }

    const storedProjectNeed = appendCallbackPreference(value.projectNeed, {
      callbackDate: value.callbackDate,
      callbackTime: value.callbackTime,
      callbackPhone: value.callbackPhone,
    });
    if (storedProjectNeed.length > MAX_PROJECT_NEED_LENGTH) {
      context.addIssue({
        code: "too_big",
        maximum: MAX_PROJECT_NEED_LENGTH,
        inclusive: true,
        origin: "string",
        path: ["projectNeed"],
        message: "Project brief is too long with callback details.",
      });
    }
  })
  .strict();

export type LeadSubmission = z.infer<typeof leadSubmissionSchema>;
