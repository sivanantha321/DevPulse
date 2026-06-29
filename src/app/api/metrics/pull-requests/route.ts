/**
 * GET /api/metrics/pull-requests
 * PR totals, latency, size buckets, and trend. Requires a session.
 * Query: from, to, repoId?, granularity?
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getPrStats } from "@/lib/metrics/pull-requests";
import { withErrorHandling, type ApiErrorBody } from "@/lib/api/error";
import { resolveMetricsParams } from "../_shared";
import type { PrStats } from "@/types/metrics";

export function GET(req: NextRequest): Promise<NextResponse<PrStats | ApiErrorBody>> {
  return withErrorHandling<PrStats | ApiErrorBody>(async () => {
    const resolved = await resolveMetricsParams(req);
    if (!resolved.ok) return resolved.response;
    const data = await getPrStats(resolved.params);
    return NextResponse.json(data);
  });
}
