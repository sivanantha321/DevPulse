/**
 * src/lib/validation/metrics.ts
 *
 * Zod schemas for the /api/metrics/* query parameters (SPEC §2.4).
 * Reused by every metric route handler so validation stays consistent.
 *
 * Rules:
 *   - from / to: required, valid ISO 8601 datetimes; from <= to.
 *   - granularity: "day" | "week", defaults to "day".
 *   - repoId: optional non-empty string (existence checked at the route).
 */

import { z } from "zod";

/** ISO 8601 datetime string (offset allowed), e.g. 2025-06-01T00:00:00Z. */
const isoDate = z.string().datetime({ offset: true });

export const metricsParamsSchema = z
  .object({
    from: isoDate,
    to: isoDate,
    repoId: z.string().min(1).optional(),
    granularity: z.enum(["day", "week"]).default("day"),
  })
  .refine((p) => new Date(p.from) <= new Date(p.to), {
    message: "`from` must be on or before `to`.",
    path: ["from"],
  });

/** Validated metrics query parameters. */
export type MetricsQuery = z.infer<typeof metricsParamsSchema>;

/** Body schema for POST /api/sync: optional repoIds restriction. */
export const syncBodySchema = z.object({
  repoIds: z.array(z.string().min(1)).optional(),
});

export type SyncBody = z.infer<typeof syncBodySchema>;

/** Parses URLSearchParams into a plain object for schema validation. */
export function searchParamsToObject(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    out[key] = value;
  }
  return out;
}
