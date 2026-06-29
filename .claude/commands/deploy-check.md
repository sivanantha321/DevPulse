---
description: Pre-deployment verification — run all quality gates and report go/no-go
allowed-tools: Bash(npm run *), Bash(npm test *), Bash(npx tsc *), Bash(npx prisma *), Bash(git status), Bash(git log *), Bash(grep *), Read
---

# Deploy Check

Run DevPulse's full pre-deployment gate and report a clear **GO / NO-GO**. Stop at the first hard failure and say what broke.

## Steps

1. **Clean tree** — `git status --short`. Warn if uncommitted changes.
2. **Lint** — `npm run lint` (zero warnings required).
3. **Type-check** — `npx tsc --noEmit`.
4. **Unit tests + coverage** — `npm run test:coverage` (must pass the 80% gate; exit 0).
5. **Production build** — `npm run build`.
6. **Secrets leak check** — `grep -rn "NEXT_PUBLIC_" src/` and confirm no secrets; verify `.env` is untracked (`git ls-files | grep .env$` → empty).
7. **Env reference** — Read `.env.example`; list any vars referenced in code but missing there.
8. **Migrations** — confirm `prisma/migrations/` is in sync with `schema.prisma` (`npx prisma migrate status` if a DB URL is set, else note it must run in CI).

## Output

Print a checklist with ✅/❌ per gate, the coverage %, and a final **GO** (all green) or **NO-GO** (list blockers). Do not deploy — this only verifies.
