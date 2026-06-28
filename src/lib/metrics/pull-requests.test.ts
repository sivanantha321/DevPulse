/**
 * src/lib/metrics/pull-requests.test.ts
 *
 * Unit tests for the pure PR aggregation helpers. No database access.
 */

import { describe, it, expect } from "vitest";
import { PrState } from "@/generated/prisma/enums";
import {
  classifyPrSize,
  averageHours,
  aggregatePrStats,
  type PrRow,
} from "./pull-requests";

describe("classifyPrSize", () => {
  it("classifies by total lines changed at each boundary", () => {
    expect(classifyPrSize(50, 0)).toBe("xs"); // ≤ 50
    expect(classifyPrSize(40, 10)).toBe("xs");
    expect(classifyPrSize(51, 0)).toBe("s"); // 51–200
    expect(classifyPrSize(100, 100)).toBe("s"); // = 200
    expect(classifyPrSize(201, 0)).toBe("m"); // 201–500
    expect(classifyPrSize(300, 200)).toBe("m"); // = 500
    expect(classifyPrSize(501, 0)).toBe("l"); // 501–1000
    expect(classifyPrSize(600, 400)).toBe("l"); // = 1000
    expect(classifyPrSize(1001, 0)).toBe("xl"); // > 1000
  });
});

describe("averageHours", () => {
  it("returns null for an empty list (no NaN)", () => {
    expect(averageHours([])).toBeNull();
  });

  it("computes a rounded mean", () => {
    expect(averageHours([10, 20, 30])).toBe(20);
    expect(averageHours([1, 2])).toBe(1.5);
    // Rounds to 2 decimals.
    expect(averageHours([1, 1, 2])).toBe(1.33);
  });
});

// Fixtures: a base PR row, overridable per test.
const baseRow = (overrides: Partial<PrRow>): PrRow => ({
  state: PrState.OPEN,
  createdAt: new Date("2025-06-15T00:00:00Z"),
  mergedAt: null,
  additions: 10,
  deletions: 0,
  firstReviewAt: null,
  ...overrides,
});

describe("aggregatePrStats", () => {
  it("returns zeroed stats for no rows", () => {
    const stats = aggregatePrStats([], "day");
    expect(stats.totals).toEqual({ open: 0, merged: 0, closed: 0 });
    expect(stats.sizeBuckets).toEqual({ xs: 0, s: 0, m: 0, l: 0, xl: 0 });
    expect(stats.avgTimeToMergeHours).toBeNull();
    expect(stats.avgReviewLatencyHours).toBeNull();
    expect(stats.series).toEqual([]);
  });

  it("tallies totals by state", () => {
    const rows: PrRow[] = [
      baseRow({ state: PrState.OPEN }),
      baseRow({ state: PrState.MERGED, mergedAt: new Date("2025-06-16T00:00:00Z") }),
      baseRow({ state: PrState.MERGED, mergedAt: new Date("2025-06-16T00:00:00Z") }),
      baseRow({ state: PrState.CLOSED }),
    ];
    expect(aggregatePrStats(rows, "day").totals).toEqual({ open: 1, merged: 2, closed: 1 });
  });

  it("computes average time-to-merge over merged PRs only", () => {
    const rows: PrRow[] = [
      // created 2025-06-15T00:00, merged 24h later
      baseRow({
        state: PrState.MERGED,
        createdAt: new Date("2025-06-15T00:00:00Z"),
        mergedAt: new Date("2025-06-16T00:00:00Z"),
      }),
      // created 2025-06-15T00:00, merged 48h later
      baseRow({
        state: PrState.MERGED,
        createdAt: new Date("2025-06-15T00:00:00Z"),
        mergedAt: new Date("2025-06-17T00:00:00Z"),
      }),
      // open PR — must not affect the average
      baseRow({ state: PrState.OPEN }),
    ];
    expect(aggregatePrStats(rows, "day").avgTimeToMergeHours).toBe(36);
  });

  it("computes average review latency from creation to first review", () => {
    const rows: PrRow[] = [
      baseRow({
        createdAt: new Date("2025-06-15T00:00:00Z"),
        firstReviewAt: new Date("2025-06-15T02:00:00Z"), // 2h
      }),
      baseRow({
        createdAt: new Date("2025-06-15T00:00:00Z"),
        firstReviewAt: new Date("2025-06-15T08:00:00Z"), // 8h
      }),
      baseRow({ firstReviewAt: null }), // never reviewed — excluded
    ];
    expect(aggregatePrStats(rows, "day").avgReviewLatencyHours).toBe(5);
  });

  it("distributes PRs across size buckets", () => {
    const rows: PrRow[] = [
      baseRow({ additions: 10, deletions: 0 }), // xs
      baseRow({ additions: 100, deletions: 50 }), // s (150)
      baseRow({ additions: 300, deletions: 0 }), // m
      baseRow({ additions: 700, deletions: 100 }), // l (800)
      baseRow({ additions: 2000, deletions: 0 }), // xl
      baseRow({ additions: 5, deletions: 5 }), // xs
    ];
    expect(aggregatePrStats(rows, "day").sizeBuckets).toEqual({
      xs: 2,
      s: 1,
      m: 1,
      l: 1,
      xl: 1,
    });
  });

  it("builds an opened-vs-merged trend bucketed by day", () => {
    const rows: PrRow[] = [
      // opened 06-15, merged 06-16
      baseRow({
        state: PrState.MERGED,
        createdAt: new Date("2025-06-15T09:00:00Z"),
        mergedAt: new Date("2025-06-16T09:00:00Z"),
      }),
      // opened 06-15, still open
      baseRow({ state: PrState.OPEN, createdAt: new Date("2025-06-15T11:00:00Z") }),
    ];
    expect(aggregatePrStats(rows, "day").series).toEqual([
      { bucket: "2025-06-15", opened: 2, merged: 0 },
      { bucket: "2025-06-16", opened: 0, merged: 1 },
    ]);
  });
});
