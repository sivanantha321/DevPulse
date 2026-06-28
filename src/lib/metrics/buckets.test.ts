/**
 * src/lib/metrics/buckets.test.ts
 *
 * Unit tests for the pure date-bucketing helpers. All dates are fixed UTC
 * instants — no wall-clock now() — so results are deterministic.
 */

import { describe, it, expect } from "vitest";
import { toDayBucket, toWeekBucket, bucketKey } from "./buckets";

describe("toDayBucket", () => {
  it("truncates to the UTC day", () => {
    expect(toDayBucket(new Date("2025-06-15T13:45:30Z"))).toBe("2025-06-15");
  });

  it("keeps an exact midnight on the same day", () => {
    expect(toDayBucket(new Date("2025-06-15T00:00:00Z"))).toBe("2025-06-15");
  });

  it("uses UTC, not local time, near a day boundary", () => {
    // 23:59 UTC stays on the 15th regardless of host timezone.
    expect(toDayBucket(new Date("2025-06-15T23:59:59Z"))).toBe("2025-06-15");
  });
});

describe("toWeekBucket", () => {
  it("aligns a mid-week day to the Monday of its ISO week", () => {
    // 2025-06-18 is a Wednesday → Monday 2025-06-16.
    expect(toWeekBucket(new Date("2025-06-18T10:00:00Z"))).toBe("2025-06-16");
  });

  it("maps Monday to itself", () => {
    expect(toWeekBucket(new Date("2025-06-16T00:00:00Z"))).toBe("2025-06-16");
  });

  it("treats Sunday as the last day of the ISO week (not the first)", () => {
    // 2025-06-22 is a Sunday → Monday 2025-06-16 (same ISO week).
    expect(toWeekBucket(new Date("2025-06-22T23:00:00Z"))).toBe("2025-06-16");
  });

  it("rolls across a month boundary correctly", () => {
    // 2025-07-01 is a Tuesday → Monday 2025-06-30.
    expect(toWeekBucket(new Date("2025-07-01T08:00:00Z"))).toBe("2025-06-30");
  });
});

describe("bucketKey", () => {
  it("dispatches to day or week", () => {
    const d = new Date("2025-06-18T10:00:00Z");
    expect(bucketKey(d, "day")).toBe("2025-06-18");
    expect(bucketKey(d, "week")).toBe("2025-06-16");
  });
});
