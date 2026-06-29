/**
 * src/lib/api/auth.ts
 *
 * Session/role helpers for route handlers.
 *
 * Phase 5 will back these with NextAuth. Until then they read the session from
 * a request stub so the 401/403 paths are real and testable. Route handlers
 * call requireSession / requireAdmin; only this file changes in Phase 5.
 */

import type { NextRequest } from "next/server";
import { errorResponse, type ApiErrorBody } from "./error";
import type { NextResponse } from "next/server";

/** Roles must match the Prisma Role enum. */
export type Role = "ADMIN" | "VIEWER";

export interface Session {
  userId: string;
  role: Role;
}

/**
 * Resolves the current session from the request, or null when unauthenticated.
 * Stub: reads `x-user-id` / `x-user-role` headers. Replaced by NextAuth in
 * Phase 5 — callers must not depend on the header mechanism.
 */
export function getSession(req: NextRequest): Session | null {
  const userId = req.headers.get("x-user-id");
  const role = req.headers.get("x-user-role");
  if (!userId || (role !== "ADMIN" && role !== "VIEWER")) {
    return null;
  }
  return { userId, role };
}

/** A guard either yields a session or short-circuits with an error response. */
export type Guard =
  | { ok: true; session: Session }
  | { ok: false; response: NextResponse<ApiErrorBody> };

/** Requires any authenticated session. */
export function requireSession(req: NextRequest): Guard {
  const session = getSession(req);
  if (!session) {
    return { ok: false, response: errorResponse("UNAUTHENTICATED", "Authentication required.") };
  }
  return { ok: true, session };
}

/** Requires an authenticated ADMIN session. */
export function requireAdmin(req: NextRequest): Guard {
  const guard = requireSession(req);
  if (!guard.ok) return guard;
  if (guard.session.role !== "ADMIN") {
    return { ok: false, response: errorResponse("FORBIDDEN", "Admin role required.") };
  }
  return guard;
}
