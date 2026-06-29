/**
 * POST /api/sync
 * Triggers a manual ingestion sync. ADMIN only.
 * Body: { repoIds?: string[] }
 * 202 { syncRunId } · 403 non-admin · 429 if a sync is already running.
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/api/auth";
import { errorResponse, withErrorHandling, type ApiErrorBody } from "@/lib/api/error";
import { syncBodySchema } from "@/lib/validation/metrics";
import { runSync } from "@/lib/github/sync";
import { SyncStatus, SyncTrigger } from "@/generated/prisma/enums";

export interface SyncTriggerResponse {
  syncRunId: string;
}

export function POST(
  req: NextRequest,
): Promise<NextResponse<SyncTriggerResponse | ApiErrorBody>> {
  return withErrorHandling<SyncTriggerResponse | ApiErrorBody>(async () => {
    const guard = await requireAdmin();
    if (!guard.ok) return guard.response;

    // Parse optional body (tolerate empty bodies).
    const raw = await req.json().catch(() => ({}));
    const parsed = syncBodySchema.safeParse(raw ?? {});
    if (!parsed.success) {
      return errorResponse("BAD_REQUEST", "Invalid request body.");
    }

    // Reject if a sync is already in progress (one at a time).
    const running = await prisma.syncRun.findFirst({ where: { status: SyncStatus.RUNNING } });
    if (running) {
      return errorResponse("RATE_LIMITED", "A sync is already running.", 429);
    }

    // Resolve optional repoIds → full names for the org-scoped sync.
    let repoFullNames: string[] | undefined;
    if (parsed.data.repoIds && parsed.data.repoIds.length > 0) {
      const repos = await prisma.repository.findMany({
        where: { id: { in: parsed.data.repoIds } },
        select: { fullName: true },
      });
      repoFullNames = repos.map((r) => r.fullName);
    }

    // Fire-and-forget: the run records its own SyncRun lifecycle.
    void runSync({ trigger: SyncTrigger.MANUAL, repoFullNames }).catch((err) => {
      console.error("Background sync failed:", err);
    });

    // Surface the just-created RUNNING run's id for polling /api/sync/status.
    const started = await prisma.syncRun.findFirst({
      where: { status: SyncStatus.RUNNING },
      orderBy: { startedAt: "desc" },
    });

    return NextResponse.json(
      { syncRunId: started?.id ?? "" },
      { status: 202 },
    );
  });
}
