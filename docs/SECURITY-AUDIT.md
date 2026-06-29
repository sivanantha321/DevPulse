# DevPulse — Security Audit (Phase 10)

> **Date:** 2026-06-29 · **Scope:** all API endpoints, auth, data access, secrets, CORS, rate limiting · **Method:** manual code review + grep + live header check.
> **Outcome:** 2 issues fixed (1 High, 1 Medium), 1 hardening fix; no critical exposure found. 161 tests pass, coverage 95% lines / 90% branches.

## Severity summary

| # | Severity | Area | Status |
|---|---|---|---|
| 1 | **High** | No rate limiting on credential login | Fixed |
| 2 | **Medium** | Missing HTTP security headers | Fixed |
| 3 | Low | Cron endpoint secret brute-forceable | Fixed |
| 4 | Info | XSS surface via avatar `<img>` | Verified safe |
| 5 | Info | CORS posture | Verified safe |
| 6 | Info | Secrets / `NEXT_PUBLIC_` | Verified safe |
| 7 | Info | SQL injection | Verified safe |

---

## Findings & fixes

### 1. HIGH — No rate limiting on auth endpoint (brute-force + CPU exhaustion)
- **File/line:** `src/lib/auth/authorize.ts:24` (login path); `POST /api/auth/[...nextauth]`
- **Finding:** Credential login ran argon2 verify on every attempt with no throttle. argon2 is intentionally costly, so unbounded attempts enable both password brute-forcing and CPU-exhaustion DoS.
- **Fix applied:** Added `src/lib/api/rate-limit.ts` (fixed-window) and gated `authorizeUser` to **5 attempts / 15 min per email**, refusing before any hash/DB hit; a successful login resets the counter. Tests: `rate-limit.test.ts`, lockout case in `authorize.test.ts`.

### 2. MEDIUM — Missing security headers
- **File/line:** `next.config.ts:3` (was empty config)
- **Finding:** No `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, or HSTS — exposing clickjacking, MIME-sniff, and referrer-leak risk. `X-Powered-By` leaked the framework.
- **Fix applied:** Added `headers()` with the 5 headers + `poweredByHeader: false`. Verified live: all five present on `/login`, `X-Powered-By` gone.

### 3. LOW — Cron secret brute-forceable
- **File/line:** `src/app/api/cron/sync/route.ts:21`
- **Finding:** `/api/cron/sync` had constant-time secret compare (good) but no request throttle.
- **Fix applied:** Per-IP limit (10/min) before the secret check. 401 unauth + 429 throttle retained.

---

## Verified safe (no change needed)

| Concern | File | Verdict |
|---|---|---|
| Authz on data APIs | `middleware.ts` + `_shared.ts:26` + each route | 401 unauth, 403 VIEWER on sync — defense-in-depth (edge + route) |
| Input validation | `lib/validation/metrics.ts` | Zod on every query/body; `from<=to`, enum, repoId 404 |
| SQL injection | all `lib/metrics`, `lib/github` | Prisma parameterized; no `$queryRawUnsafe` |
| XSS | `TeamActivityTable.tsx:53` | React escapes; avatar `src` only, no `dangerouslySetInnerHTML` |
| CORS | (none) | Same-origin only; no permissive `Access-Control-*` |
| Secrets | repo | `.env` gitignored, untracked; no token literals; no `NEXT_PUBLIC_` secret |

## Per-endpoint matrix

| Endpoint | Authn | Authz | Validation | Rate limit |
|---|---|---|---|---|
| `/api/auth/[...nextauth]` | — | — | argon2 | **5/15m/email** |
| `/api/repositories` | 401 | session | n/a | session |
| `/api/metrics/*` | 401 | session | Zod 400/404 | session |
| `/api/sync` | 401 | 403 ADMIN | Zod + 429 lock | single-run lock |
| `/api/sync/status` | 401 | session | n/a | session |
| `/api/cron/sync` | bearer | secret | — | **10/min/IP** + 429 lock |

## Residual risk
- Rate limiter is in-memory (single-instance). Multi-instance needs Redis; documented in `rate-limit.ts`. Acceptable for single-org scope.
