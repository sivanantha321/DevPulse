/**
 * src/lib/metrics/pull-requests.ts
 *
 * Pull-request statistics: state totals, average time-to-merge, average
 * review latency, size-bucket distribution, and an opened-vs-merged trend.
 *
 * Pure aggregation helpers (classifyPrSize, aggregatePrStats, averageHours)
 * are separated from the Prisma query (getPrStats) for unit-testing without a
 * database.
 */

import { prisma } from "@/lib/db";
import { PrState } from "@/generated/prisma/enums";
import { bucketKey } from "./buckets";
import type {
  Granularity,
  PrSizeBuckets,
  PrStats,
  PrTotals,
  PrTrendBucket,
  MetricsParams,
} from "@/types/metrics";

/** Minimal PR row shape required for aggregation. */
export interface PrRow {
  state: PrState;
  createdAt: Date;
  mergedAt: Date | null;
  additions: number;
  deletions: number;
  /** Earliest review submission for this PR, or null if never reviewed. */
  firstReviewAt: Date | null;
}

/** Hours between two dates. */
const MS_PER_HOUR = 60 * 60 * 1000;

function hoursBetween(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / MS_PER_HOUR;
}

/**
 * Classifies a PR by total lines changed (additions + deletions):
 *   xs ≤ 50, s ≤ 200, m ≤ 500, l ≤ 1000, xl > 1000.
 */
export function classifyPrSize(additions: number, deletions: number): keyof PrSizeBuckets {
  const total = additions + deletions;
  if (total <= 50) return "xs";
  if (total <= 200) return "s";
  if (total <= 500) return "m";
  if (total <= 1000) return "l";
  return "xl";
}

/** Mean of a list of numbers, or null when empty (avoids NaN). */
export function averageHours(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  // Round to 2 decimals for stable, presentable output.
  return Math.round((sum / values.length) * 100) / 100;
}

/**
 * Aggregates PR rows into totals, size buckets, latency averages, and an
 * opened-vs-merged trend series. Pure: no I/O. Series buckets are ascending.
 */
export function aggregatePrStats(rows: PrRow[], granularity: Granularity): PrStats {
  const totals: PrTotals = { open: 0, merged: 0, closed: 0 };
  const sizeBuckets: PrSizeBuckets = { xs: 0, s: 0, m: 0, l: 0, xl: 0 };
  const timeToMerge: number[] = [];
  const reviewLatency: number[] = [];
  const trend = new Map<string, PrTrendBucket>();

  const ensureBucket = (key: string): PrTrendBucket => {
    let bucket = trend.get(key);
    if (!bucket) {
      bucket = { bucket: key, opened: 0, merged: 0 };
      trend.set(key, bucket);
    }
    return bucket;
  };

  for (const row of rows) {
    // Totals by state.
    if (row.state === PrState.OPEN) totals.open += 1;
    else if (row.state === PrState.MERGED) totals.merged += 1;
    else totals.closed += 1;

    // Size distribution.
    sizeBuckets[classifyPrSize(row.additions, row.deletions)] += 1;

    // Time-to-merge (merged PRs only).
    if (row.mergedAt) {
      timeToMerge.push(hoursBetween(row.createdAt, row.mergedAt));
    }

    // Review latency: creation → first review.
    if (row.firstReviewAt) {
      reviewLatency.push(hoursBetween(row.createdAt, row.firstReviewAt));
    }

    // Trend: opened bucketed by createdAt, merged by mergedAt.
    ensureBucket(bucketKey(row.createdAt, granularity)).opened += 1;
    if (row.mergedAt) {
      ensureBucket(bucketKey(row.mergedAt, granularity)).merged += 1;
    }
  }

  const series = [...trend.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));

  return {
    totals,
    avgTimeToMergeHours: averageHours(timeToMerge),
    avgReviewLatencyHours: averageHours(reviewLatency),
    sizeBuckets,
    series,
  };
}

/**
 * Returns pull-request statistics for a window, optionally scoped to a single
 * repository. PRs are selected by creation date within [from, to].
 */
export async function getPrStats(
  params: MetricsParams & { granularity?: Granularity },
): Promise<PrStats> {
  const granularity: Granularity = params.granularity ?? "day";

  const prs = await prisma.pullRequest.findMany({
    where: {
      createdAt: { gte: new Date(params.from), lte: new Date(params.to) },
      ...(params.repoId ? { repoId: params.repoId } : {}),
    },
    select: {
      state: true,
      createdAt: true,
      mergedAt: true,
      additions: true,
      deletions: true,
      // Earliest review per PR for latency: ordered ascending, take first.
      reviews: {
        select: { submittedAt: true },
        orderBy: { submittedAt: "asc" },
        take: 1,
      },
    },
  });

  const rows: PrRow[] = prs.map((pr) => ({
    state: pr.state,
    createdAt: pr.createdAt,
    mergedAt: pr.mergedAt,
    additions: pr.additions,
    deletions: pr.deletions,
    firstReviewAt: pr.reviews[0]?.submittedAt ?? null,
  }));

  return aggregatePrStats(rows, granularity);
}
