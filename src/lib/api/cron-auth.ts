/**
 * src/lib/api/cron-auth.ts
 *
 * Bearer-token check for the scheduled cron endpoint. Uses a constant-time
 * comparison to avoid leaking the secret via timing. Pure and testable.
 */

import { timingSafeEqual } from "node:crypto";

/** Constant-time string equality (length-safe). */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Still compare to keep timing uniform, then fail.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/**
 * Returns true when the Authorization header carries the configured
 * CRON_SECRET as a bearer token. Returns false when the header is missing,
 * malformed, or the secret is unset/mismatched.
 */
export function isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  if (!authorization) return false;
  const [scheme, token] = authorization.split(" ");
  if (scheme !== "Bearer" || !token) return false;
  return safeEqual(token, secret);
}
