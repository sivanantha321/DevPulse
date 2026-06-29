/**
 * src/lib/api/rate-limit.test.ts — fixed-window limiter.
 */

import { describe, it, expect } from "vitest";
import { rateLimit, resetRateLimit } from "./rate-limit";

describe("rateLimit", () => {
  it("allows up to the limit then blocks", () => {
    const k = "t1";
    expect(rateLimit(k, 2, 1000, 0).allowed).toBe(true);
    expect(rateLimit(k, 2, 1000, 0).allowed).toBe(true);
    const blocked = rateLimit(k, 2, 1000, 0);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("resets after the window elapses", () => {
    const k = "t2";
    rateLimit(k, 1, 1000, 0);
    expect(rateLimit(k, 1, 1000, 500).allowed).toBe(false);
    expect(rateLimit(k, 1, 1000, 1500).allowed).toBe(true);
  });

  it("resetRateLimit clears the counter", () => {
    const k = "t3";
    rateLimit(k, 1, 1000, 0);
    resetRateLimit(k);
    expect(rateLimit(k, 1, 1000, 0).allowed).toBe(true);
  });
});
