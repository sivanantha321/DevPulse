/**
 * src/app/api/metrics/_shared.ts
 *
 * Shared request handling for the /api/metrics/* routes: session check, Zod
 * validation of query params, and repoId existence (404). Keeps the three
 * metric handlers to a single line each.
 */

import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/api/auth";
import { errorResponse, type ApiErrorBody } from "@/lib/api/error";
import { metricsParamsSchema, searchParamsToObject, type MetricsQuery } from "@/lib/validation/metrics";
import type { NextResponse } from "next/server";

export type ResolvedParams =
  | { ok: true; params: MetricsQuery }
  | { ok: false; response: NextResponse<ApiErrorBody> };

/**
 * Authenticates, validates query params, and verifies repoId exists.
 * Returns either the parsed params or a ready-to-send error response
 * (401 unauthenticated, 400 invalid params, 404 unknown repoId).
 */
export async function resolveMetricsParams(req: NextRequest): Promise<ResolvedParams> {
  const session = await requireSession();
  if (!session.ok) return { ok: false, response: session.response };

  const obj = searchParamsToObject(req.nextUrl.searchParams);
  const parsed = metricsParamsSchema.safeParse(obj);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      response: errorResponse("BAD_REQUEST", first?.message ?? "Invalid query parameters."),
    };
  }

  if (parsed.data.repoId) {
    const repo = await prisma.repository.findUnique({
      where: { id: parsed.data.repoId },
      select: { id: true },
    });
    if (!repo) {
      return { ok: false, response: errorResponse("NOT_FOUND", "Repository not found.") };
    }
  }

  return { ok: true, params: parsed.data };
}
