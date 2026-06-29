/**
 * src/app/api/sync/route.test.ts — POST /api/sync (ADMIN, 429 lock, 202).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const syncFindFirst = vi.fn();
const repoFindMany = vi.fn();
const runSync = vi.fn();
const authMock = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    syncRun: { findFirst: (...a: unknown[]) => syncFindFirst(...a) },
    repository: { findMany: (...a: unknown[]) => repoFindMany(...a) },
  },
}));
vi.mock("@/lib/github/sync", () => ({ runSync: (...a: unknown[]) => runSync(...a) }));

import { POST } from "./route";

const post = (role: string | null, body: unknown = {}) => {
  authMock.mockResolvedValue(role ? { user: { id: "u", role } } : null);
  return new NextRequest("http://localhost/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
};

beforeEach(() => {
  syncFindFirst.mockReset();
  repoFindMany.mockReset();
  runSync.mockReset();
  authMock.mockReset();
  runSync.mockResolvedValue({ syncRunId: "s1" });
});

describe("POST /api/sync", () => {
  it("401 unauthenticated", async () => {
    expect((await POST(post(null))).status).toBe(401);
  });

  it("403 for a viewer", async () => {
    expect((await POST(post("VIEWER"))).status).toBe(403);
  });

  it("429 when a sync is already running", async () => {
    syncFindFirst.mockResolvedValue({ id: "running" });
    expect((await POST(post("ADMIN"))).status).toBe(429);
    expect(runSync).not.toHaveBeenCalled();
  });

  it("202 with syncRunId when admin triggers a sync", async () => {
    syncFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "new-run" });
    const res = await POST(post("ADMIN"));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ syncRunId: "new-run" });
    expect(runSync).toHaveBeenCalledOnce();
  });

  it("resolves repoIds to full names", async () => {
    syncFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "x" });
    repoFindMany.mockResolvedValue([{ fullName: "o/a" }]);
    await POST(post("ADMIN", { repoIds: ["r1"] }));
    expect(runSync).toHaveBeenCalledWith(expect.objectContaining({ repoFullNames: ["o/a"] }));
  });

  // ── Edge cases ──────────────────────────────────────────────────────────────
  it("400 on a non-array repoIds body", async () => {
    expect((await POST(post("ADMIN", { repoIds: "oops" }))).status).toBe(400);
    expect(runSync).not.toHaveBeenCalled();
  });

  it("202 with empty syncRunId when the started run can't be re-read", async () => {
    syncFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const res = await POST(post("ADMIN"));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ syncRunId: "" });
  });
});
