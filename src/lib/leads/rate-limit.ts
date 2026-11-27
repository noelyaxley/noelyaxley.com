import { createHash } from "node:crypto";

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

export class BoundedRateLimiter {
  private readonly entries = new Map<string, RateLimitEntry>();

  constructor(
    private readonly limit = 5,
    private readonly windowMs = 15 * 60 * 1_000,
    private readonly maxEntries = 5_000,
  ) {}

  consume(key: string, now = Date.now()): RateLimitResult {
    this.prune(now);

    const current = this.entries.get(key);
    if (current && current.resetAt > now) {
      current.count += 1;
      this.entries.delete(key);
      this.entries.set(key, current);

      if (current.count > this.limit) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1_000)),
        };
      }
      return { allowed: true };
    }

    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, { count: 1, resetAt: now + this.windowMs });
    return { allowed: true };
  }

  reset() {
    this.entries.clear();
  }

  get size() {
    return this.entries.size;
  }

  private prune(now: number) {
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key);
    }
  }
}

function firstIp(value: string | null) {
  return value?.split(",", 1)[0]?.trim().slice(0, 64) || "unknown";
}

export function requestFingerprint(
  request: Request,
  env: Record<string, string | undefined> = process.env,
) {
  // Vercel overwrites this platform header to prevent direct IP spoofing. In
  // other runtimes, forwarded headers may be caller-controlled. Use one coarse
  // process bucket there instead of pretending an untrusted value is an identity.
  const networkKey =
    env.VERCEL === "1"
      ? `vercel:${firstIp(request.headers.get("x-vercel-forwarded-for"))}`
      : "untrusted-proxy";

  return createHash("sha256").update(networkKey).digest("hex");
}
