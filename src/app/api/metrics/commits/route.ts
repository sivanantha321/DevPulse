/**
 * GET /api/metrics/commits
 * Commit-frequency series. Requires a session. Query: from, to, repoId?, granularity?
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getCommitSeries } from "@/lib/metrics/commits";
import { withErrorHandling, type ApiErrorBody } from "@/lib/api/error";
import { resolveMetricsParams } from "../_shared";
import type { CommitSeries } from "@/types/metrics";

export function GET(req: NextRequest): Promise<NextResponse<CommitSeries | ApiErrorBody>> {
  return withErrorHandling<CommitSeries | ApiErrorBody>(async () => {
    const resolved = await resolveMetricsParams(req);
    if (!resolved.ok) return resolved.response;
    const data = await getCommitSeries(resolved.params);
    return NextResponse.json(data);
  });
}
