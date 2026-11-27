import { describe, expect, it } from "vitest";
import { BoundedRateLimiter, requestFingerprint } from "@/lib/leads/rate-limit";

describe("BoundedRateLimiter", () => {
  it("limits within the window and expires entries", () => {
    const limiter = new BoundedRateLimiter(2, 1_000, 10);
    expect(limiter.consume("a", 0)).toEqual({ allowed: true });
    expect(limiter.consume("a", 100)).toEqual({ allowed: true });
    expect(limiter.consume("a", 200)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
    expect(limiter.consume("a", 1_001)).toEqual({ allowed: true });
  });

  it("bounds memory by evicting the least recently seen entry", () => {
    const limiter = new BoundedRateLimiter(2, 10_000, 2);
    limiter.consume("a", 0);
    limiter.consume("b", 1);
    limiter.consume("c", 2);
    expect(limiter.size).toBe(2);
    expect(limiter.consume("a", 3)).toEqual({ allowed: true });
  });
});

describe("requestFingerprint", () => {
  it("ignores spoofable forwarded headers outside Vercel", () => {
    const first = requestFingerprint(
      new Request("https://example.com", {
        headers: { "x-forwarded-for": "198.51.100.1", "user-agent": "first" },
      }),
      {},
    );
    const second = requestFingerprint(
      new Request("https://example.com", {
        headers: { "x-forwarded-for": "203.0.113.2", "user-agent": "second" },
      }),
      {},
    );
    expect(first).toBe(second);
  });

  it("uses the Vercel-controlled forwarding header on Vercel", () => {
    const makeRequest = (ip: string) =>
      new Request("https://example.com", {
        headers: {
          "x-vercel-forwarded-for": ip,
        },
      });
    expect(requestFingerprint(makeRequest("198.51.100.1"), { VERCEL: "1" })).not.toBe(
      requestFingerprint(makeRequest("203.0.113.2"), { VERCEL: "1" }),
    );
  });
});
