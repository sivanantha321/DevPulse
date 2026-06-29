/**
 * src/lib/api/error.test.ts — uniform error response + wrapper.
 */

import { describe, it, expect } from "vitest";
import { errorResponse, withErrorHandling } from "./error";
import { NextResponse } from "next/server";

describe("errorResponse", () => {
  it("maps codes to default statuses with a uniform body", async () => {
    const res = errorResponse("BAD_REQUEST", "bad");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: "BAD_REQUEST", message: "bad" } });
  });

  it("allows a status override (CONFLICT as 429)", () => {
    expect(errorResponse("RATE_LIMITED", "busy", 429).status).toBe(429);
  });

  it("maps each code", () => {
    expect(errorResponse("UNAUTHENTICATED", "").status).toBe(401);
    expect(errorResponse("FORBIDDEN", "").status).toBe(403);
    expect(errorResponse("NOT_FOUND", "").status).toBe(404);
    expect(errorResponse("INTERNAL", "").status).toBe(500);
  });
});

describe("withErrorHandling", () => {
  it("passes through a successful response", async () => {
    const res = await withErrorHandling(async () => NextResponse.json({ ok: true }));
    expect(res.status).toBe(200);
  });

  it("converts a thrown error to 500", async () => {
    const res = await withErrorHandling(async () => {
      throw new Error("boom");
    });
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: { code: "INTERNAL" } });
  });
});
