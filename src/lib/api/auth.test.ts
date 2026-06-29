/**
 * src/lib/api/auth.test.ts — session/role guards backed by NextAuth (mocked).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));

import { getSession, requireSession, requireAdmin } from "./auth";

beforeEach(() => authMock.mockReset());

describe("getSession", () => {
  it("returns null when no session", async () => {
    authMock.mockResolvedValue(null);
    expect(await getSession()).toBeNull();
  });
  it("returns null when session lacks a user id", async () => {
    authMock.mockResolvedValue({ user: {} });
    expect(await getSession()).toBeNull();
  });
  it("maps an authenticated session", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "ADMIN" } });
    expect(await getSession()).toEqual({ userId: "u1", role: "ADMIN" });
  });
});

describe("requireSession", () => {
  it("401 when unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    const g = await requireSession();
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.response.status).toBe(401);
  });
  it("passes for a viewer", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "VIEWER" } });
    expect((await requireSession()).ok).toBe(true);
  });
});

describe("requireAdmin", () => {
  it("401 unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    const g = await requireAdmin();
    if (!g.ok) expect(g.response.status).toBe(401);
  });
  it("403 for a viewer", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "VIEWER" } });
    const g = await requireAdmin();
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.response.status).toBe(403);
  });
  it("passes for an admin", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "ADMIN" } });
    expect((await requireAdmin()).ok).toBe(true);
  });
});
