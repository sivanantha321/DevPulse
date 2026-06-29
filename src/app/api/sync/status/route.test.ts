/**
 * src/app/api/sync/status/route.test.ts — GET /api/sync/status.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const findMany = vi.fn();
const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/db", () => ({ prisma: { syncRun: { findMany: (...a: unknown[]) => findMany(...a) } } }));

import { GET, toSyncRunDto } from "./route";

const req = () => new NextRequest("http://localhost/api/sync/status");

beforeEach(() => {
  findMany.mockReset();
  authMock.mockReset();
  authMock.mockResolvedValue({ user: { id: "u", role: "VIEWER" } });
});

describe("GET /api/sync/status", () => {
  it("401 unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    expect((await GET(req())).status).toBe(401);
  });

  it("returns null latest and empty recent when no runs", async () => {
    findMany.mockResolvedValue([]);
    const res = await GET(req());
    expect(await res.json()).toEqual({ latest: null, recent: [] });
  });

  it("returns latest as the first run", async () => {
    findMany.mockResolvedValue([
      { id: "a", status: "SUCCESS", trigger: "MANUAL", startedAt: new Date("2025-06-02T00:00:00Z"), finishedAt: new Date("2025-06-02T00:01:00Z"), reposSynced: 1, commitsIngested: 5, prsIngested: 2, error: null },
    ]);
    const res = await GET(req());
    const body = await res.json();
    expect(body.latest.id).toBe("a");
    expect(body.recent).toHaveLength(1);
  });

  // ── Edge cases ──────────────────────────────────────────────────────────────
  it("surfaces a RUNNING latest run", async () => {
    findMany.mockResolvedValue([
      { id: "r", status: "RUNNING", trigger: "SCHEDULED", startedAt: new Date("2025-06-03T00:00:00Z"), finishedAt: null, reposSynced: 0, commitsIngested: 0, prsIngested: 0, error: null },
    ]);
    const body = await (await GET(req())).json();
    expect(body.latest.status).toBe("RUNNING");
    expect(body.latest.finishedAt).toBeNull();
  });

  it("includes a FAILED run's error message", async () => {
    findMany.mockResolvedValue([
      { id: "f", status: "FAILED", trigger: "MANUAL", startedAt: new Date("2025-06-03T00:00:00Z"), finishedAt: new Date("2025-06-03T00:00:05Z"), reposSynced: 0, commitsIngested: 0, prsIngested: 0, error: "rate limit" },
    ]);
    const body = await (await GET(req())).json();
    expect(body.latest.error).toBe("rate limit");
  });
});

describe("toSyncRunDto", () => {
  it("serializes dates to ISO", () => {
    const dto = toSyncRunDto({
      id: "x", status: "RUNNING", trigger: "SCHEDULED",
      startedAt: new Date("2025-06-01T00:00:00Z"), finishedAt: null,
      reposSynced: 0, commitsIngested: 0, prsIngested: 0, error: null,
    });
    expect(dto.startedAt).toBe("2025-06-01T00:00:00.000Z");
    expect(dto.finishedAt).toBeNull();
  });
});
