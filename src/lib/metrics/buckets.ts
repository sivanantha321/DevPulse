/**
 * src/lib/metrics/buckets.ts
 *
 * Pure date-bucketing helpers shared by the series metrics (commits, PR trend).
 *
 * All bucketing is UTC-based and deterministic — given a Date it returns a
 * stable ISO bucket key, independent of the host timezone or wall clock.
 */

import type { Granularity } from "@/types/metrics";

/** Milliseconds in one day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the UTC day bucket (midnight) for a date, as an ISO date string
 * (`YYYY-MM-DD`).
 */
export function toDayBucket(date: Date): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}

/**
 * Returns the UTC week bucket for a date as an ISO date string, aligned to the
 * Monday of that ISO week (`YYYY-MM-DD`). Sunday is treated as the last day of
 * the week (ISO 8601), not the first.
 */
export function toWeekBucket(date: Date): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  const utcMidnight = Date.UTC(y, m, d);
  // getUTCDay: 0 = Sunday … 6 = Saturday. Shift so Monday = 0.
  const dayOfWeek = new Date(utcMidnight).getUTCDay();
  const mondayOffset = (dayOfWeek + 6) % 7;
  const monday = utcMidnight - mondayOffset * DAY_MS;
  return new Date(monday).toISOString().slice(0, 10);
}

/** Returns the bucket key for a date at the requested granularity. */
export function bucketKey(date: Date, granularity: Granularity): string {
  return granularity === "week" ? toWeekBucket(date) : toDayBucket(date);
}
