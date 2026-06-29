/**
 * POST /api/cron/sync
 * Scheduled ingestion sync. Bearer-guarded by CRON_SECRET (no session).
 * 202 { syncRunId } · 401 if missing/wrong secret · 429 if a sync is running.
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { errorResponse, withErrorHandling, type ApiErrorBody } from "@/lib/api/error";
import { isAuthorizedCron } from "@/lib/api/cron-auth";
import { rateLimit } from "@/lib/api/rate-limit";
import { runSync } from "@/lib/github/sync";
import { SyncStatus, SyncTrigger } from "@/generated/prisma/enums";

export interface CronSyncResponse {
  syncRunId: string;
}

export function POST(req: NextRequest): Promise<NextResponse<CronSyncResponse | ApiErrorBody>> {
  return withErrorHandling<CronSyncResponse | ApiErrorBody>(async () => {
    // Throttle by source IP so the bearer secret can't be brute-forced.
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!rateLimit(`cron:${ip}`, 10, 60_000).allowed) {
      return errorResponse("RATE_LIMITED", "Too many requests.", 429);
    }
    if (!isAuthorizedCron(req.headers.get("authorization"), process.env["CRON_SECRET"])) {
      return errorResponse("UNAUTHENTICATED", "Invalid or missing cron secret.");
    }

    // One sync at a time.
    const running = await prisma.syncRun.findFirst({ where: { status: SyncStatus.RUNNING } });
    if (running) {
      return errorResponse("RATE_LIMITED", "A sync is already running.", 429);
    }

    // Fire-and-forget: the run records its own SyncRun lifecycle.
    void runSync({ trigger: SyncTrigger.SCHEDULED }).catch((err) => {
      console.error("Scheduled sync failed:", err);
    });

    const started = await prisma.syncRun.findFirst({
      where: { status: SyncStatus.RUNNING },
      orderBy: { startedAt: "desc" },
    });

    return NextResponse.json({ syncRunId: started?.id ?? "" }, { status: 202 });
  });
}
