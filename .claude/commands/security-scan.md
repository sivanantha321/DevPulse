---
description: Security audit of the codebase — endpoints, secrets, injection, CORS, rate limiting
allowed-tools: Bash(npm audit *), Bash(grep *), Bash(git ls-files *), Glob, Grep, Read
---

# Security Scan

Audit DevPulse for the same classes covered in `docs/SECURITY-AUDIT.md`. Read each API route fully before judging it. Report findings as **severity · file:line · finding · recommended fix**.

## Checks

1. **Dependency audit** — `npm audit --audit-level=high` (high/critical block).
2. **Endpoints** — for every `src/app/api/**/route.ts`: authn (session/bearer), authz (ADMIN where mutating), Zod input validation, error contract. Flag any unguarded mutation.
3. **Injection** — `grep -rn "queryRawUnsafe\|executeRawUnsafe" src/` (must be none); confirm queries go through Prisma. XSS: `grep -rn "dangerouslySetInnerHTML\|innerHTML" src/`.
4. **Secrets** — `git ls-files | grep -E "\.env$"` (must be empty); `grep -rn "NEXT_PUBLIC_" src/` (no secret behind it); scan for token literals (`github_pat_`, `sk-`, hardcoded passwords).
5. **CORS** — confirm no permissive `Access-Control-Allow-Origin: *`; same-origin only.
6. **Rate limiting** — confirm `authorizeUser` and `/api/cron/sync` are throttled (`src/lib/api/rate-limit.ts`).
7. **Headers** — confirm `next.config.ts` sets X-Frame-Options, nosniff, HSTS, Referrer-Policy, `poweredByHeader:false`.

## Output

Severity table + per-finding fix. End with a one-line risk verdict. Do not change code unless asked — report only.
