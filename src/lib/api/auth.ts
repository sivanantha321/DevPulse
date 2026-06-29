/**
 * src/lib/api/auth.ts
 *
 * Session/role guards for route handlers, backed by NextAuth (src/auth.ts).
 * Guards are async — they read the JWT session from the request cookies via
 * `auth()`. A session provider can be injected for unit tests.
 */

import { errorResponse, type ApiErrorBody } from "./error";
import type { NextResponse } from "next/server";
import { auth } from "@/auth";

/** Roles must match the Prisma Role enum. */
export type Role = "ADMIN" | "VIEWER";

export interface Session {
  userId: string;
  role: Role;
}

/** Resolves the current session, or null when unauthenticated. */
export async function getSession(): Promise<Session | null> {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  return { userId: session.user.id, role: session.user.role };
}

/** A guard either yields a session or short-circuits with an error response. */
export type Guard =
  | { ok: true; session: Session }
  | { ok: false; response: NextResponse<ApiErrorBody> };

/** Requires any authenticated session. */
export async function requireSession(): Promise<Guard> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: errorResponse("UNAUTHENTICATED", "Authentication required.") };
  }
  return { ok: true, session };
}

/** Requires an authenticated ADMIN session. */
export async function requireAdmin(): Promise<Guard> {
  const guard = await requireSession();
  if (!guard.ok) return guard;
  if (guard.session.role !== "ADMIN") {
    return { ok: false, response: errorResponse("FORBIDDEN", "Admin role required.") };
  }
  return guard;
}
