/**
 * src/lib/metrics/commits.test.ts
 *
 * Unit tests for the pure commit-series aggregator. No database access —
 * aggregateCommitSeries is exercised directly with deterministic rows.
 */

import { describe, it, expect } from "vitest";
import { aggregateCommitSeries, type CommitRow } from "./commits";

const row = (authoredAt: string, additions: number, deletions: number): CommitRow => ({
  authoredAt: new Date(authoredAt),
  additions,
  deletions,
});

describe("aggregateCommitSeries", () => {
  it("returns an empty series for no rows", () => {
    expect(aggregateCommitSeries([], "day")).toEqual([]);
  });

  it("sums count and line changes per day bucket", () => {
    const rows: CommitRow[] = [
      row("2025-06-15T09:00:00Z", 10, 2),
      row("2025-06-15T18:00:00Z", 5, 1),
      row("2025-06-16T12:00:00Z", 20, 0),
    ];
    expect(aggregateCommitSeries(rows, "day")).toEqual([
      { bucket: "2025-06-15", count: 2, additions: 15, deletions: 3 },
      { bucket: "2025-06-16", count: 1, additions: 20, deletions: 0 },
    ]);
  });

  it("groups by ISO week when granularity is week", () => {
    const rows: CommitRow[] = [
      row("2025-06-16T09:00:00Z", 1, 0), // Monday
      row("2025-06-18T09:00:00Z", 2, 0), // Wednesday — same week
      row("2025-06-23T09:00:00Z", 4, 0), // next Monday
    ];
    expect(aggregateCommitSeries(rows, "week")).toEqual([
      { bucket: "2025-06-16", count: 2, additions: 3, deletions: 0 },
      { bucket: "2025-06-23", count: 1, additions: 4, deletions: 0 },
    ]);
  });

  it("returns buckets in ascending chronological order regardless of input order", () => {
    const rows: CommitRow[] = [
      row("2025-06-20T00:00:00Z", 1, 0),
      row("2025-06-10T00:00:00Z", 1, 0),
      row("2025-06-15T00:00:00Z", 1, 0),
    ];
    const buckets = aggregateCommitSeries(rows, "day").map((b) => b.bucket);
    expect(buckets).toEqual(["2025-06-10", "2025-06-15", "2025-06-20"]);
  });
});
