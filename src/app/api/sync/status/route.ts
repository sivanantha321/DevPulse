/**
 * GET /api/sync/status
 * Latest sync plus recent history. Requires a session.
 * Response: { latest: SyncRun | null, recent: SyncRun[] }
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/api/auth";
import { withErrorHandling, type ApiErrorBody } from "@/lib/api/error";

export interface SyncRunDto {
  id: string;
  status: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  reposSynced: number;
  commitsIngested: number;
  prsIngested: number;
  error: string | null;
}

export interface SyncStatusResponse {
  latest: SyncRunDto | null;
  recent: SyncRunDto[];
}

interface SyncRunRow {
  id: string;
  status: string;
  trigger: string;
  startedAt: Date;
  finishedAt: Date | null;
  reposSynced: number;
  commitsIngested: number;
  prsIngested: number;
  error: string | null;
}

export function toSyncRunDto(run: SyncRunRow): SyncRunDto {
  return {
    id: run.id,
    status: run.status,
    trigger: run.trigger,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
    reposSynced: run.reposSynced,
    commitsIngested: run.commitsIngested,
    prsIngested: run.prsIngested,
    error: run.error,
  };
}

export function GET(
  req: NextRequest,
): Promise<NextResponse<SyncStatusResponse | ApiErrorBody>> {
  return withErrorHandling<SyncStatusResponse | ApiErrorBody>(async () => {
    const session = await requireSession();
    if (!session.ok) return session.response;

    const recent = await prisma.syncRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 10,
    });

    return NextResponse.json({
      latest: recent[0] ? toSyncRunDto(recent[0]) : null,
      recent: recent.map(toSyncRunDto),
    });
  });
}
