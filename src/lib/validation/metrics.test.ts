/**
 * src/lib/validation/metrics.test.ts
 * Unit tests for the Zod schemas and search-param helper.
 */

import { describe, it, expect } from "vitest";
import {
  metricsParamsSchema,
  syncBodySchema,
  searchParamsToObject,
} from "./metrics";

describe("metricsParamsSchema", () => {
  const from = "2025-06-01T00:00:00Z";
  const to = "2025-06-30T00:00:00Z";

  it("accepts a valid range and defaults granularity to day", () => {
    const r = metricsParamsSchema.safeParse({ from, to });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.granularity).toBe("day");
  });

  it("accepts day and week granularity", () => {
    expect(metricsParamsSchema.safeParse({ from, to, granularity: "week" }).success).toBe(true);
    expect(metricsParamsSchema.safeParse({ from, to, granularity: "month" }).success).toBe(false);
  });

  it("rejects non-ISO dates", () => {
    expect(metricsParamsSchema.safeParse({ from: "nope", to }).success).toBe(false);
  });

  it("rejects from after to", () => {
    const r = metricsParamsSchema.safeParse({ from: to, to: from });
    expect(r.success).toBe(false);
  });

  it("requires both from and to", () => {
    expect(metricsParamsSchema.safeParse({ from }).success).toBe(false);
  });

  it("accepts an optional repoId", () => {
    const r = metricsParamsSchema.safeParse({ from, to, repoId: "abc" });
    expect(r.success).toBe(true);
  });
});

describe("syncBodySchema", () => {
  it("accepts empty and repoIds array", () => {
    expect(syncBodySchema.safeParse({}).success).toBe(true);
    expect(syncBodySchema.safeParse({ repoIds: ["a", "b"] }).success).toBe(true);
  });
  it("rejects non-string repoIds", () => {
    expect(syncBodySchema.safeParse({ repoIds: [1] }).success).toBe(false);
  });
});

describe("searchParamsToObject", () => {
  it("flattens URLSearchParams", () => {
    const p = new URLSearchParams("from=a&to=b&repoId=c");
    expect(searchParamsToObject(p)).toEqual({ from: "a", to: "b", repoId: "c" });
  });
});
