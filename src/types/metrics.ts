/**
 * src/types/metrics.ts
 *
 * Shared types for the metrics layer (src/lib/metrics).
 *
 * All three metric functions accept the same MetricsParams shape. `from` and
 * `to` are ISO 8601 date strings (validated at the route layer with Zod);
 * the metric functions parse them into Date instances internally.
 */

/** Time-bucket granularity for series metrics. */
export type Granularity = "day" | "week";

/**
 * Common parameters accepted by every metric function.
 * `from` / `to` are inclusive ISO 8601 timestamps bounding the query window.
 */
export interface MetricsParams {
  from: string;
  to: string;
  /** Optional repository id; when omitted, metrics aggregate across all repos. */
  repoId?: string;
}

/** Parameters for the commit-frequency series (adds granularity). */
export interface CommitSeriesParams extends MetricsParams {
  /** Bucketing granularity. Defaults to "day" when omitted. */
  granularity?: Granularity;
}

// ===========================================================================
// Commit metrics
// ===========================================================================

/** A single time bucket in the commit-frequency series. */
export interface CommitBucket {
  /** Bucket start as an ISO date string (UTC, day- or week-aligned). */
  bucket: string;
  count: number;
  additions: number;
  deletions: number;
}

/** Response shape for GET /api/metrics/commits. */
export interface CommitSeries {
  series: CommitBucket[];
}

// ===========================================================================
// Pull-request metrics
// ===========================================================================

/** Open / merged / closed PR counts within the window. */
export interface PrTotals {
  open: number;
  merged: number;
  closed: number;
}

/**
 * PR size distribution by total lines changed (additions + deletions):
 *   xs ≤ 50, s ≤ 200, m ≤ 500, l ≤ 1000, xl > 1000.
 */
export interface PrSizeBuckets {
  xs: number;
  s: number;
  m: number;
  l: number;
  xl: number;
}

/** A single time bucket in the PR open-vs-merged trend series. */
export interface PrTrendBucket {
  bucket: string;
  opened: number;
  merged: number;
}

/** Response shape for GET /api/metrics/pull-requests. */
export interface PrStats {
  totals: PrTotals;
  /** Mean hours from PR creation to merge (merged PRs only); null if none. */
  avgTimeToMergeHours: number | null;
  /** Mean hours from PR creation to first review; null if none reviewed. */
  avgReviewLatencyHours: number | null;
  sizeBuckets: PrSizeBuckets;
  series: PrTrendBucket[];
}

// ===========================================================================
// Team metrics
// ===========================================================================

/** Per-contributor activity rollup within the window. */
export interface TeamContributor {
  id: string;
  login: string | null;
  avatarUrl: string | null;
  commits: number;
  prsOpened: number;
  prsMerged: number;
  reviews: number;
}

/** Response shape for GET /api/metrics/team. */
export interface TeamActivity {
  contributors: TeamContributor[];
}
