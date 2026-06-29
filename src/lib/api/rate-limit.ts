/**
 * src/lib/api/rate-limit.ts
 *
 * Minimal in-memory fixed-window rate limiter. Suitable for a single-instance
 * deployment (one org, one server). For multi-instance, back this with Redis.
 *
 * Used to throttle credential login attempts — argon2 verification is
 * deliberately expensive, so unbounded attempts are both a brute-force and a
 * CPU-exhaustion vector.
 */

interface Window {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Window>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

/**
 * Records a hit for `key` and reports whether it is within `limit` per
 * `windowMs`. Pure of time only via the injected `now` for testability.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterMs: 0 };
  }
  existing.count += 1;
  if (existing.count > limit) {
    return { allowed: false, remaining: 0, retryAfterMs: existing.resetAt - now };
  }
  return { allowed: true, remaining: limit - existing.count, retryAfterMs: 0 };
}

/** Clears a key's window (e.g. on successful login). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
