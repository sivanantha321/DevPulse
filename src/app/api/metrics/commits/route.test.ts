/**
 * src/app/api/metrics/commits/route.test.ts
 *
 * Route tests for GET /api/metrics/commits: 401, 400, 404, 200, 500.
 * The metrics layer and prisma are mocked — no DB.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const getCommitSeries = vi.fn();
const findUnique = vi.fn();
const authMock = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/metrics/commits", () => ({ getCommitSeries: (...a: unknown[]) => getCommitSeries(...a) }));
vi.mock("@/lib/db", () => ({ prisma: { repository: { findUnique: (...a: unknown[]) => findUnique(...a) } } }));

import { GET } from "./route";

const FROM = "2025-06-01T00:00:00Z";
const TO = "2025-06-30T00:00:00Z";
const VIEWER = { user: { id: "u", role: "VIEWER" } };

function req(query: string) {
  return new NextRequest(`http://localhost/api/metrics/commits?${query}`);
}

beforeEach(() => {
  getCommitSeries.mockReset();
  findUnique.mockReset();
  authMock.mockReset();
  authMock.mockResolvedValue(VIEWER);
});

describe("GET /api/metrics/commits", () => {
  it("401 when unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    const res = await GET(req(`from=${FROM}&to=${TO}`));
    expect(res.status).toBe(401);
  });

  it("400 on invalid params", async () => {
    const res = await GET(req("from=bad&to=also-bad"));
    expect(res.status).toBe(400);
    expect(getCommitSeries).not.toHaveBeenCalled();
  });

  it("404 when repoId does not exist", async () => {
    findUnique.mockResolvedValue(null);
    const res = await GET(req(`from=${FROM}&to=${TO}&repoId=missing`));
    expect(res.status).toBe(404);
  });

  it("200 returns the series", async () => {
    getCommitSeries.mockResolvedValue({ series: [{ bucket: "2025-06-10", count: 2, additions: 5, deletions: 1 }] });
    const res = await GET(req(`from=${FROM}&to=${TO}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ series: [{ bucket: "2025-06-10", count: 2, additions: 5, deletions: 1 }] });
  });

  it("500 when the service throws", async () => {
    getCommitSeries.mockRejectedValue(new Error("db down"));
    const res = await GET(req(`from=${FROM}&to=${TO}`));
    expect(res.status).toBe(500);
  });

  // ── Edge cases ──────────────────────────────────────────────────────────────
  it("400 when from is after to", async () => {
    const res = await GET(req(`from=${TO}&to=${FROM}`));
    expect(res.status).toBe(400);
    expect(getCommitSeries).not.toHaveBeenCalled();
  });

  it("400 when a required date is missing", async () => {
    const res = await GET(req(`from=${FROM}`));
    expect(res.status).toBe(400);
  });

  it("200 with an empty series when there is no data", async () => {
    getCommitSeries.mockResolvedValue({ series: [] });
    const res = await GET(req(`from=${FROM}&to=${TO}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ series: [] });
  });
});
