---
description: Scaffold a new feature — API route, component, and tests, following project conventions
argument-hint: <feature-name> (e.g. issue-stats)
allowed-tools: Bash(npm run *), Bash(npx tsc *), Read, Write, Edit, Glob
---

# Add Feature: $1

Scaffold a new metric/feature end-to-end, matching DevPulse conventions (CLAUDE.md). Default to the existing patterns; ask only if the data shape is unclear.

## Convention reminders
- Service logic in `src/lib/` (pure helper + thin Prisma fn split), never inline in routes.
- Routes: validate with Zod, guard with `requireSession`/`requireAdmin`, wrap in `withErrorHandling`, return typed `NextResponse`.
- Components: PascalCase, server by default, `"use client"` only at interactive leaves; SWR + Card/Spinner/EmptyState/ErrorState.
- Co-locate `*.test.ts(x)`; no `any`; named exports; `@/` imports.

## Steps for "$1"
1. **Types** — add DTOs to `src/types/metrics.ts` (or a new `src/types/$1.ts`).
2. **Service** — `src/lib/metrics/$1.ts`: pure aggregator + `getX(params)` via `prisma`; unit test `$1.test.ts`.
3. **Route** — `src/app/api/metrics/$1/route.ts`: reuse `resolveMetricsParams` + `withErrorHandling`; route test for 401/400/404/200/500.
4. **Component** — `src/components/$1Card.tsx` (CC, SWR keyed on filters, loading/empty/error) + chart in `src/components/charts/` if needed; wire into the dashboard grid.
5. **Verify** — `npx tsc --noEmit`, `npm run lint`, `npm test`. Add ≥2 edge cases. Report files created.

Mirror `commits.ts` / `CommitFrequencyCard.tsx` as the reference implementation.
