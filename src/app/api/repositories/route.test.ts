/**
 * src/app/api/repositories/route.test.ts
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const findMany = vi.fn();
const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/db", () => ({ prisma: { repository: { findMany: (...a: unknown[]) => findMany(...a) } } }));

import { GET } from "./route";

const req = () => new NextRequest("http://localhost/api/repositories");

beforeEach(() => {
  findMany.mockReset();
  authMock.mockReset();
  authMock.mockResolvedValue({ user: { id: "u", role: "VIEWER" } });
});

describe("GET /api/repositories", () => {
  it("401 unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    expect((await GET(req())).status).toBe(401);
  });

  it("200 serializes repos with ISO lastSyncedAt", async () => {
    findMany.mockResolvedValue([
      { id: "r1", fullName: "o/a", isPrivate: false, lastSyncedAt: new Date("2025-06-01T00:00:00Z") },
      { id: "r2", fullName: "o/b", isPrivate: true, lastSyncedAt: null },
    ]);
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      repos: [
        { id: "r1", fullName: "o/a", isPrivate: false, lastSyncedAt: "2025-06-01T00:00:00.000Z" },
        { id: "r2", fullName: "o/b", isPrivate: true, lastSyncedAt: null },
      ],
    });
  });

  // ── Edge cases ──────────────────────────────────────────────────────────────
  it("200 with an empty list when no repos are synced", async () => {
    findMany.mockResolvedValue([]);
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ repos: [] });
  });

  it("allows any authenticated role (admin)", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "ADMIN" } });
    findMany.mockResolvedValue([]);
    expect((await GET(req())).status).toBe(200);
  });
});
