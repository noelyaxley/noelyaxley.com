import { expect, it } from "vitest";
import { isBillingOrigin } from "../../src/lib/billing/request-origin";

const site = "https://example.test";
it.each([
  [site, "same-origin", true],
  ["null", "same-origin", true],
  ["null", "same-site", false],
  ["null", "cross-site", false],
  ["null", "", false],
  ["https://other.example", "same-origin", false],
] as const)("checks Origin %s and Fetch Metadata %s", (origin, source, expected) => {
  const request = new Request(site, { headers: { origin, "sec-fetch-site": source } });
  expect(isBillingOrigin(request, site)).toBe(expected);
});
