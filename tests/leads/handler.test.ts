import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLeadPostHandler } from "@/lib/leads/handler";
import type { RateLimitResult } from "@/lib/leads/rate-limit";

const store = vi.fn();
const scheduleDelivery = vi.fn();
const consume = vi.fn<(key: string, now?: number) => RateLimitResult>(() => ({
  allowed: true,
}));
const post = createLeadPostHandler({ limiter: { consume }, store, scheduleDelivery });

const valid = {
  submissionId: "49b80bf4-32fd-4a82-8916-cab6ff004f2e",
  origin: "start",
  name: "Noel",
  email: "hello@example.com",
  projectNeed: "Build a clearer customer enquiry path.",
  company: "",
};

function request(body: unknown) {
  return new Request("https://noelyaxley.com/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("lead POST handler", () => {
  beforeEach(() => {
    store.mockReset();
    scheduleDelivery.mockReset();
    consume.mockReset();
    consume.mockReturnValue({ allowed: true });
  });

  it("stores a valid lead without its honeypot", async () => {
    store.mockResolvedValue("created");
    const response = await post(request(valid));
    expect(response.status).toBe(200);
    expect(store).toHaveBeenCalledWith(
      expect.not.objectContaining({ company: expect.anything() }),
    );
    expect(scheduleDelivery).toHaveBeenCalledOnce();
  });

  it("stores homepage callback details once in the project need", async () => {
    store.mockResolvedValue("created");
    const response = await post(
      request({
        ...valid,
        origin: "homepage",
        projectNeed: "Help customers see their next step without calling us.",
        callbackDate: "2099-05-01",
        callbackTime: "17:00",
        callbackPhone: "0412 345 678",
      }),
    );
    expect(response.status).toBe(200);
    expect(store).toHaveBeenCalledWith(
      expect.objectContaining({
        projectNeed:
          "Help customers see their next step without calling us.\n\nPreferred callback (Australia/Sydney):\nDate: 2099-05-01\nTime: 17:00\nPhone: 0412 345 678",
      }),
    );
    expect(store.mock.calls[0]?.[0]).not.toHaveProperty("callbackDate");
    expect(store.mock.calls[0]?.[0]).not.toHaveProperty("callbackTime");
    expect(store.mock.calls[0]?.[0]).not.toHaveProperty("callbackPhone");
  });

  it("masks a filled honeypot without writing", async () => {
    const response = await post(request({ ...valid, company: "bot.example" }));
    expect(response.status).toBe(200);
    expect(store).not.toHaveBeenCalled();
    expect(consume).not.toHaveBeenCalled();
    expect(scheduleDelivery).not.toHaveBeenCalled();
  });

  it("returns a safe validation failure", async () => {
    const response = await post(request({ ...valid, email: "not-an-email" }));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Please check the form and try again.",
    });
  });

  it("returns a safe storage failure", async () => {
    store.mockRejectedValue(new Error("contains private database details"));
    const response = await post(request(valid));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private database details");
    expect(scheduleDelivery).not.toHaveBeenCalled();
  });

  it("returns retry guidance when limited", async () => {
    consume.mockReturnValue({
      allowed: false,
      retryAfterSeconds: 42,
    });
    const response = await post(request(valid));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    expect(store).not.toHaveBeenCalled();
  });
});
