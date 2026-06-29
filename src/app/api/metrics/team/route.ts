/**
 * GET /api/metrics/team
 * Per-contributor activity rollup. Requires a session. Query: from, to, repoId?
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getTeamActivity } from "@/lib/metrics/team";
import { withErrorHandling, type ApiErrorBody } from "@/lib/api/error";
import { resolveMetricsParams } from "../_shared";
import type { TeamActivity } from "@/types/metrics";

export function GET(req: NextRequest): Promise<NextResponse<TeamActivity | ApiErrorBody>> {
  return withErrorHandling<TeamActivity | ApiErrorBody>(async () => {
    const resolved = await resolveMetricsParams(req);
    if (!resolved.ok) return resolved.response;
    const data = await getTeamActivity(resolved.params);
    return NextResponse.json(data);
  });
}
