/**
 * src/lib/api/auth.test.ts — session/role guards (stub for Phase 5).
 */

import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { getSession, requireSession, requireAdmin } from "./auth";

const reqWith = (headers: Record<string, string>) =>
  new NextRequest("http://localhost/api/x", { headers });

describe("getSession", () => {
  it("returns null without headers", () => {
    expect(getSession(reqWith({}))).toBeNull();
  });
  it("returns null for an invalid role", () => {
    expect(getSession(reqWith({ "x-user-id": "u1", "x-user-role": "BOGUS" }))).toBeNull();
  });
  it("parses a valid session", () => {
    expect(getSession(reqWith({ "x-user-id": "u1", "x-user-role": "ADMIN" }))).toEqual({
      userId: "u1",
      role: "ADMIN",
    });
  });
});

describe("requireSession", () => {
  it("blocks unauthenticated with 401", async () => {
    const g = requireSession(reqWith({}));
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.response.status).toBe(401);
  });
  it("passes for a viewer", () => {
    expect(requireSession(reqWith({ "x-user-id": "u", "x-user-role": "VIEWER" })).ok).toBe(true);
  });
});

describe("requireAdmin", () => {
  it("401 unauthenticated", async () => {
    const g = requireAdmin(reqWith({}));
    if (!g.ok) expect(g.response.status).toBe(401);
  });
  it("403 for a viewer", async () => {
    const g = requireAdmin(reqWith({ "x-user-id": "u", "x-user-role": "VIEWER" }));
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.response.status).toBe(403);
  });
  it("passes for an admin", () => {
    expect(requireAdmin(reqWith({ "x-user-id": "u", "x-user-role": "ADMIN" })).ok).toBe(true);
  });
});
