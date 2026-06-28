/**
 * src/lib/metrics/commits.ts
 *
 * Commit-frequency metric: commits bucketed by day or week within a window,
 * with summed line additions/deletions per bucket.
 *
 * The aggregation logic (aggregateCommitSeries) is a pure function over rows,
 * separated from the Prisma query (getCommitSeries) so it can be unit-tested
 * without a database — mirroring the mappers/fetchers split in src/lib/github.
 */

import { prisma } from "@/lib/db";
import { bucketKey } from "./buckets";
import type {
  CommitBucket,
  CommitSeries,
  CommitSeriesParams,
  Granularity,
} from "@/types/metrics";

/** Minimal commit row shape required for series aggregation. */
export interface CommitRow {
  authoredAt: Date;
  additions: number;
  deletions: number;
}

/**
 * Buckets commit rows by the given granularity and sums counts and line
 * changes per bucket. Pure: no I/O. Buckets are returned in ascending order.
 */
export function aggregateCommitSeries(
  rows: CommitRow[],
  granularity: Granularity,
): CommitBucket[] {
  const byBucket = new Map<string, CommitBucket>();

  for (const row of rows) {
    const key = bucketKey(row.authoredAt, granularity);
    const existing = byBucket.get(key);
    if (existing) {
      existing.count += 1;
      existing.additions += row.additions;
      existing.deletions += row.deletions;
    } else {
      byBucket.set(key, {
        bucket: key,
        count: 1,
        additions: row.additions,
        deletions: row.deletions,
      });
    }
  }

  return [...byBucket.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
}

/**
 * Returns the commit-frequency series for a window, optionally scoped to a
 * single repository. Defaults to daily granularity.
 */
export async function getCommitSeries(
  params: CommitSeriesParams,
): Promise<CommitSeries> {
  const granularity: Granularity = params.granularity ?? "day";

  const rows = await prisma.commit.findMany({
    where: {
      authoredAt: { gte: new Date(params.from), lte: new Date(params.to) },
      ...(params.repoId ? { repoId: params.repoId } : {}),
    },
    select: { authoredAt: true, additions: true, deletions: true },
  });

  return { series: aggregateCommitSeries(rows, granularity) };
}
