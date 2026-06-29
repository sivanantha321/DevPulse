/**
 * Route tests for GET /api/metrics/pull-requests and /team.
 * The shared param resolver is exercised by commits.test; here we confirm
 * each route wires to the right service and returns 200 / 401.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const getPrStats = vi.fn();
const getTeamActivity = vi.fn();
const authMock = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/metrics/pull-requests", () => ({ getPrStats: (...a: unknown[]) => getPrStats(...a) }));
vi.mock("@/lib/metrics/team", () => ({ getTeamActivity: (...a: unknown[]) => getTeamActivity(...a) }));
vi.mock("@/lib/db", () => ({ prisma: { repository: { findUnique: vi.fn() } } }));

import { GET as prGet } from "./pull-requests/route";
import { GET as teamGet } from "./team/route";

const Q = "from=2025-06-01T00:00:00Z&to=2025-06-30T00:00:00Z";
const req = (path: string) => new NextRequest(`http://localhost/api/metrics/${path}?${Q}`);

beforeEach(() => {
  getPrStats.mockReset();
  getTeamActivity.mockReset();
  authMock.mockReset();
  authMock.mockResolvedValue({ user: { id: "u", role: "VIEWER" } });
});

describe("GET /api/metrics/pull-requests", () => {
  it("200 returns stats", async () => {
    getPrStats.mockResolvedValue({ totals: { open: 1, merged: 2, closed: 0 } });
    const res = await prGet(req("pull-requests"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ totals: { merged: 2 } });
  });
  it("401 unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    expect((await prGet(req("pull-requests"))).status).toBe(401);
  });
  it("400 when from is after to (edge)", async () => {
    const bad = new NextRequest("http://localhost/api/metrics/pull-requests?from=2025-12-31T00:00:00Z&to=2025-01-01T00:00:00Z");
    expect((await prGet(bad)).status).toBe(400);
  });
  it("200 with zero totals when empty (edge)", async () => {
    getPrStats.mockResolvedValue({ totals: { open: 0, merged: 0, closed: 0 } });
    expect((await prGet(req("pull-requests"))).status).toBe(200);
  });
});

describe("GET /api/metrics/team", () => {
  it("200 returns contributors", async () => {
    getTeamActivity.mockResolvedValue({ contributors: [] });
    const res = await teamGet(req("team"));
    expect(res.status).toBe(200);
  });
  it("401 unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    expect((await teamGet(req("team"))).status).toBe(401);
  });
  it("400 on missing dates (edge)", async () => {
    const bad = new NextRequest("http://localhost/api/metrics/team");
    expect((await teamGet(bad)).status).toBe(400);
  });
  it("200 with empty contributors (edge)", async () => {
    getTeamActivity.mockResolvedValue({ contributors: [] });
    expect((await teamGet(req("team"))).status).toBe(200);
  });
});
