/**
 * src/middleware.ts
 *
 * Edge auth gate. Uses the edge-safe authConfig (no argon2/Prisma) to read the
 * JWT and protect the dashboard plus the data/sync APIs. Unauthenticated users
 * are redirected to /login (pages) or rejected (APIs). The /api/auth/* and
 * /api/cron/* routes are intentionally excluded (cron is bearer-guarded).
 */

import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

/** Path prefixes that require an authenticated session. */
const PROTECTED_API = ["/api/metrics", "/api/repositories", "/api/sync"];

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = Boolean(req.auth?.user);

  const isProtectedApi = PROTECTED_API.some((p) => pathname.startsWith(p));
  if (isProtectedApi && !isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
      { status: 401 },
    );
  }

  // Everything else under matcher (dashboard pages) → redirect to login.
  if (!isProtectedApi && !isLoggedIn) {
    const url = new URL("/login", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
});

export const config = {
  // Protect dashboard root + the data/sync APIs; exclude auth, cron, login, static.
  matcher: ["/", "/api/metrics/:path*", "/api/repositories", "/api/sync/:path*"],
};
