/**
 * GET /api/repositories
 * Lists synced repositories for filter dropdowns. Requires a session.
 * Response: { repos: [{ id, fullName, isPrivate, lastSyncedAt }] }
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/api/auth";
import { withErrorHandling, type ApiErrorBody } from "@/lib/api/error";

export interface RepositoryListItem {
  id: string;
  fullName: string;
  isPrivate: boolean;
  lastSyncedAt: string | null;
}

export interface RepositoryListResponse {
  repos: RepositoryListItem[];
}

export function GET(
  req: NextRequest,
): Promise<NextResponse<RepositoryListResponse | ApiErrorBody>> {
  return withErrorHandling<RepositoryListResponse | ApiErrorBody>(async () => {
    const session = await requireSession();
    if (!session.ok) return session.response;

    const repos = await prisma.repository.findMany({
      select: { id: true, fullName: true, isPrivate: true, lastSyncedAt: true },
      orderBy: { fullName: "asc" },
    });

    return NextResponse.json({
      repos: repos.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        isPrivate: r.isPrivate,
        lastSyncedAt: r.lastSyncedAt ? r.lastSyncedAt.toISOString() : null,
      })),
    });
  });
}
