# DevPulse

> **Status:** Implemented (Phases 0–10 complete). Stack and patterns below reflect the shipped code. When reality and this document diverge, fix the code or update this file so they stay in sync.

## Project Description

DevPulse is a developer analytics dashboard. It connects to GitHub repositories and visualizes engineering activity over time:

- **Commit frequency** — commits per author / repo / time bucket, with trend lines.
- **PR stats** — open/merged/closed counts, time-to-merge, review latency, PR size.
- **Team activity** — per-contributor and per-team rollups across repositories.

The goal is to give engineering teams a clear, historical view of how work flows through their repos.

## Architecture Overview

DevPulse is a single Next.js application backed by PostgreSQL via Prisma. Data is ingested from the GitHub API, persisted, then read back by the dashboard.

### Stack

| Layer        | Technology                          |
| ------------ | ----------------------------------- |
| Framework    | Next.js 16 (App Router)             |
| Language     | TypeScript (strict)                 |
| ORM          | Prisma 7 (`@prisma/adapter-pg`)     |
| Database     | PostgreSQL 16                       |
| Auth         | NextAuth v5 (Credentials + argon2)  |
| GitHub       | Octokit (throttle + retry)          |
| Styling      | Tailwind CSS v4 (CSS-based config)  |
| UI data      | SWR · Recharts                      |
| Test / CI    | Vitest (80% gate) · GitHub Actions  |

### Data flow

```
GitHub API ──► Ingestion layer ──► PostgreSQL ──► Server Components / Route Handlers ──► Dashboard UI
              (lib/github + jobs)   (via Prisma)    (read + aggregate)                   (charts)
```

1. **Ingestion** pulls commits, PRs, and review data from the GitHub REST/GraphQL API and upserts normalized rows into Postgres. Treat it as idempotent — re-running a sync must not duplicate rows.
2. **Aggregation** happens in query/service functions (`lib/`), close to the database. Components receive already-shaped data, not raw rows.
3. **Presentation** is React Server Components by default; charts and interactive controls are Client Components.

### Directory layout (as built)

```
src/
  app/
    (dashboard)/        # auth-guarded dashboard group (layout + page)
    api/                # metrics/*, repositories, sync, sync/status, cron/sync, auth
    login/              # credentials sign-in
  components/           # cards, charts/, ui/ primitives, FilterBar, SyncButton
  lib/
    github/             # client, fetchers, mappers, sync (ingestion)
    db/                 # lazy Prisma singleton (Proxy + pg adapter)
    metrics/            # commits, pull-requests, team aggregators
    api/                # error, auth guards, rate-limit, cron-auth, fetcher
    auth/               # authorize, password (argon2)
  types/                # metrics, filters, next-auth.d.ts
  auth.ts · auth.config.ts · middleware.ts
prisma/                 # schema.prisma, migrations/, seed.ts
docs/                   # SPEC.md, API.md, SECURITY-AUDIT.md
.github/workflows/      # ci.yml, build.yml, cron-sync.yml
```

### Key patterns

- **Pure/IO split:** each `lib/` module separates pure helpers (unit-tested, no DB) from a thin Prisma query — see `metrics/commits.ts`, `github/mappers.ts`.
- **Lazy Prisma singleton:** `lib/db` is a Proxy that builds the client on first use, so importing service code in tests needs no DB.
- **Auth:** edge-safe `auth.config.ts` for middleware; Node `auth.ts` does argon2 verify. Routes guard with `requireSession`/`requireAdmin`; cron uses constant-time bearer. Login + cron are rate-limited.

## Coding Conventions

### Naming

- **Variables / functions:** `camelCase`.
- **React components & their files:** `PascalCase` (`CommitChart.tsx`).
- **Non-component files (lib, utils, hooks):** `kebab-case` (`github-client.ts`, `use-date-range.ts`); hooks are prefixed `use`.
- **Types & interfaces:** `PascalCase`. Do not prefix interfaces with `I`.
- **Constants:** `UPPER_SNAKE_CASE` for true module-level constants.
- **Database:** model names `PascalCase` singular in `schema.prisma` (`PullRequest`); columns `camelCase` in Prisma, mapped to `snake_case` in Postgres via `@map` where useful.

### File structure & style

- **TypeScript strict mode on.** No `any` — prefer `unknown` plus narrowing. No non-null `!` assertions without a clear comment justifying them.
- **Server Components by default.** Add `"use client"` only when a component needs state, effects, or browser APIs. Keep client components small and at the leaves.
- **Data access stays in `lib/`.** Components and route handlers call service functions; they do not build queries inline.
- **One Prisma client instance** (singleton in `lib/db`) to avoid exhausting connections in dev.
- **Named exports** for components and utilities; reserve `default` exports for Next.js route/page files where the framework requires them.
- **Path aliases:** import via `@/` (e.g. `@/lib/metrics`), not long relative chains.
- **Styling:** Tailwind v4 utility classes in JSX (config lives in `globals.css`, not a JS file). Extract shared patterns into components, not `@apply` soup.
- **Formatting/linting:** Prettier + ESLint are the source of truth. Run them before committing; do not hand-format around them.

## Testing Strategy

- **Unit tests** for `lib/` logic — metric aggregations and GitHub-response mapping are the highest-value targets. Pure functions, no live network.
- **Integration tests** for ingestion and DB queries against a real Postgres (disposable test DB on `:5433`), with GitHub mocked at the fetcher boundary. Never hit the live GitHub API in tests. Run via `npm run test:integration`.
- **Component tests** for interactive client components (FilterBar, SyncButton) covering behavior, not snapshots of markup.
- **Conventions:** co-locate tests as `*.test.ts(x)` next to the code under test. Tests must be deterministic — no reliance on wall-clock `now`, network, or test ordering. Seed fixtures explicitly.
- `npm test` runs the suite; `npm run test:coverage` enforces the 80% lines/branches gate (CI blocks below it).

## Scope Boundaries

To keep the project focused, DevPulse **does not** include:

- **Non-GitHub sources** — no GitLab, Bitbucket, Jira, or generic Git host support.
- **Real-time streaming** — analytics are based on periodic syncs, not live event streams. There is no live-updating socket layer.
- **Code-quality / static analysis** — DevPulse measures activity (commits, PRs, reviews), not code coverage, complexity, or lint quality.
- **Individual performance ranking** — metrics are for team visibility and process insight, not for ranking or evaluating individuals.
- **CI/CD or deployment management** — it observes repo history; it does not trigger builds, deploys, or pipelines.
- **Writing back to GitHub** — read-only against the GitHub API. DevPulse never opens PRs, comments, or mutates repos.
- **Multi-tenant SaaS billing** — no subscription, billing, or org-billing layer is in scope at this stage.
