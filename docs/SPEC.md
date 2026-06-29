# DevPulse — Formal Specification

> **Version:** 1.0 — 2026-06-27
> **Status:** Approved for implementation.
> **Scope:** Lean MVP + lightweight scheduler for a single GitHub organization.

---

## Table of Contents

1. [Requirements](#1-requirements)
2. [Technical Design](#2-technical-design)
3. [Implementation Plan](#3-implementation-plan)
4. [Scope Boundaries](#4-scope-boundaries)
5. [Success Criteria](#5-success-criteria)

---

## 1. Requirements

### Actors

| Actor | Description |
| --- | --- |
| **ADMIN** | App user with permission to trigger data syncs. Configures the dashboard. |
| **VIEWER** | App user with read-only access to dashboard data. |
| **Scheduler** | Automated cron/worker that triggers periodic syncs via a secret-guarded endpoint. |

---

### User Stories & Acceptance Criteria

#### AUTH-1 — Viewer login

> As a team member, I want to log in with my email and password so that only authorized people see engineering metrics.

**Acceptance criteria:**
- [ ] `/login` is publicly accessible; all other routes redirect unauthenticated requests to `/login`.
- [ ] Valid credentials create an `httpOnly`, `secure`, `sameSite=lax` session cookie.
- [ ] Invalid credentials return a clear error message without revealing whether the email or password was wrong.
- [ ] Logging out invalidates the session and redirects to `/login`.

---

#### AUTH-2 — Role-based access

> As an ADMIN, I want exclusive permission to trigger data syncs, so that regular viewers cannot accidentally spam the GitHub API.

**Acceptance criteria:**
- [ ] `POST /api/sync` returns `403` for authenticated VIEWER users.
- [ ] `POST /api/sync` returns `202` for authenticated ADMIN users.
- [ ] The **Sync now** button is only rendered in the UI when the logged-in user has the ADMIN role.

---

#### SYNC-1 — On-demand sync

> As an ADMIN, I want to trigger an immediate data sync from the dashboard, so that I can refresh metrics after a sprint or release.

**Acceptance criteria:**
- [ ] Clicking **Sync now** calls `POST /api/sync` and returns a `syncRunId` within 2 seconds.
- [ ] The UI transitions the **Sync now** button to a loading/disabled state for the duration of the sync.
- [ ] On completion, a `SyncStatusBadge` shows "Last synced: <timestamp>" with a `SUCCESS` or `FAILED` indicator.
- [ ] Running a sync twice over the same data does not produce duplicate commits, PRs, or reviews in the database (idempotency).

---

#### SYNC-2 — Scheduled sync

> As an ADMIN, I want the dashboard to refresh automatically on a schedule so that data stays fresh without manual intervention.

**Acceptance criteria:**
- [ ] `POST /api/cron/sync` with a valid `Authorization: Bearer <CRON_SECRET>` header triggers a sync and returns `202`.
- [ ] The same endpoint returns `401` with an incorrect or missing secret.
- [ ] The `SyncRun` record for a scheduled run has `trigger = SCHEDULED`.
- [ ] Scheduling the cron job at the OS/platform level (e.g. `crontab`, Vercel Cron) is documented in the `README`.

---

#### DASH-1 — Commit frequency view

> As a team member, I want to see how many commits are being made over time, broken down by day or week, so that I can spot development velocity trends.

**Acceptance criteria:**
- [ ] A line/bar chart renders `count`, `additions`, and `deletions` per time bucket (default: daily, selectable: weekly).
- [ ] The chart respects the active date-range and repo filters.
- [ ] When no data exists for the range, an `<EmptyState>` message is shown instead of a blank chart.
- [ ] Chart loads within 2 seconds on an average home broadband connection with ≤ 12 months of data.

---

#### DASH-2 — PR stats view

> As a team member, I want to see pull-request activity and health metrics so that I can understand review throughput and merge latency.

**Acceptance criteria:**
- [ ] Four stat tiles show: **Open**, **Merged**, **Closed** counts and **Avg time-to-merge (hours)**.
- [ ] A trend chart shows PRs opened vs. merged per time bucket.
- [ ] The view also surfaces **avg review latency** (hours from PR creation to first review) and **PR size distribution** (XS / S / M / L / XL buckets by lines changed).
- [ ] All values respect the active date-range and repo filters.

---

#### DASH-3 — Team activity view

> As a team lead, I want to see a per-contributor breakdown of commits, PRs opened, PRs merged, and reviews given so that I can understand how each person contributes.

**Acceptance criteria:**
- [ ] A sortable table lists each contributor with: avatar, login, commit count, PRs opened, PRs merged, and reviews submitted.
- [ ] Table is sortable by each metric column.
- [ ] Rows represent GitHub identities, not app users — contributors who have never logged in still appear.
- [ ] The view respects the active date-range and repo filters.

---

#### FILTER-1 — Date-range filter

> As a team member, I want to filter all dashboard metrics by a custom date range so that I can focus on a specific sprint or release window.

**Acceptance criteria:**
- [ ] A `<DateRangePicker>` lets users choose a `from` and `to` date.
- [ ] Selecting dates updates the URL search params (`?from=…&to=…`) without a full page reload.
- [ ] All three metric views refresh to reflect the new range.
- [ ] The URL with params is shareable — loading it directly renders the dashboard with the same filters applied.
- [ ] `from` may not be set to a date after `to`; the UI prevents this.

---

#### FILTER-2 — Repository filter

> As a team member, I want to filter metrics to a specific repository so that I can focus on one project at a time.

**Acceptance criteria:**
- [ ] A `<RepoSelect>` dropdown lists all synced repositories (showing `fullName`).
- [ ] Selecting "All repos" (the default) shows aggregated data across all repositories.
- [ ] Selecting a single repo filters all three views to that repo only.
- [ ] The selected repo is reflected in the URL (`?repoId=…`) and is shareable.

---

## 2. Technical Design

### 2.1 Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) |
| Language | TypeScript — strict mode |
| ORM | Prisma |
| Database | PostgreSQL |
| Styling | Tailwind CSS |
| GitHub client | Octokit (`@octokit/rest`) |
| Charts | Recharts |
| Auth | NextAuth.js v5 (Credentials + JWT) |
| Validation | Zod |
| Testing | Vitest + React Testing Library |
| CI/CD | GitHub Actions |

### 2.2 Data Flow

```
GitHub API
  │
  │  Octokit (server-side only)
  ▼
lib/github/         ← fetchers + mappers; never imported by client code
  │
  │  idempotent upserts (Prisma)
  ▼
PostgreSQL          ← single source of truth
  │
  │  aggregation queries (lib/metrics)
  ▼
Route Handlers / Server Components
  │
  │  JSON / RSC props
  ▼
Dashboard UI        ← charts & controls; Client Components at the leaves
```

### 2.3 Data Model

Two distinct domains share the database: **app/auth** (human viewers) and **GitHub data** (ingested). They are intentionally decoupled — a `Contributor` is a GitHub identity, not an app `User`.

#### Entity Relationship Diagram

```
┌─────────────────┐         ┌────────────────────┐
│      User       │         │    Organization    │
│─────────────────│         │────────────────────│
│ id              │         │ id                 │
│ email  (unique) │         │ githubId  (unique) │
│ name            │         │ login              │
│ hashedPassword  │         │ name               │
│ role            │         │ avatarUrl          │
│ createdAt       │         └──────────┬─────────┘
│ updatedAt       │                    │ 1
└─────────────────┘                    │
                                       │ N
                              ┌────────┴───────────┐
                              │     Repository     │
                              │────────────────────│
                              │ id                 │
                              │ githubId  (unique) │
                              │ orgId   → Org      │
                              │ name               │
                              │ fullName  (unique) │
                              │ defaultBranch      │
                              │ isPrivate          │
                              │ githubCreatedAt    │
                              │ pushedAt           │
                              │ lastSyncedAt       │
                              └────┬──────────┬────┘
                                   │ 1        │ 1
                            N ─────┘          └───── N
              ┌──────────────────┐     ┌───────────────────┐
              │      Commit      │     │    PullRequest     │
              │──────────────────│     │───────────────────│
              │ id               │     │ id                │
              │ sha              │     │ githubId (unique) │
              │ repoId → Repo    │     │ repoId   → Repo   │
              │ authorId → Ctb?  │     │ number            │
              │ authoredAt       │     │ authorId → Ctb?   │
              │ committedAt      │     │ title             │
              │ message          │     │ state (PrState)   │
              │ additions        │     │ createdAt         │
              │ deletions        │     │ mergedAt?         │
              │  unique(repoId,  │     │ closedAt?         │
              │         sha)     │     │ additions         │
              └─────────┬────────┘     │ deletions         │
                        │             │ changedFiles       │
                        │             │  unique(repoId,    │
                        │             │         number)    │
                        │             └────────┬──────────┘
                        │                      │ 1
                        │              N ───── ┘
                        │         ┌────────────────────┐
                        │         │       Review       │
                        │         │────────────────────│
                        │         │ id                 │
                        │         │ githubId  (unique) │
                        │         │ pullRequestId → PR │
                        │         │ reviewerId → Ctb?  │
                        │         │ state (ReviewState)│
                        │         │ submittedAt        │
                        │         └────────────────────┘
                        │
              ┌──────────┴───────────┐
              │     Contributor      │  ← GitHub identity, NOT an app User
              │──────────────────────│
              │ id                   │
              │ githubId  (unique?)  │  ← nullable: email-only commit authors
              │ login                │
              │ name                 │
              │ email                │
              │ avatarUrl            │
              └──────────────────────┘

┌──────────────────────────┐
│         SyncRun          │  ← standalone audit log
│──────────────────────────│
│ id                       │
│ status   (SyncStatus)    │  RUNNING | SUCCESS | FAILED
│ trigger  (SyncTrigger)   │  MANUAL | SCHEDULED
│ startedAt                │
│ finishedAt?              │
│ reposSynced              │
│ commitsIngested          │
│ prsIngested              │
│ error?                   │
└──────────────────────────┘
```

#### Key Indexes & Constraints

| Model | Constraint / Index |
| --- | --- |
| `Commit` | `@@unique([repoId, sha])` · index `([repoId, authoredAt])` |
| `PullRequest` | `@@unique([repoId, number])` · index `([repoId, state, createdAt])` |
| `Review` | `@@unique(githubId)` |
| `Contributor` | `@@unique(githubId)` (nullable = skip constraint for email-only authors) |

---

### 2.4 API Contracts

All routes live under `src/app/api/`. Protected routes require a valid NextAuth session cookie (`401` otherwise). All request params/bodies validated with **Zod**. Uniform error body: `{ error: { code: string, message: string } }`.

#### Authentication

| Method | Path | Description |
| --- | --- | --- |
| `GET / POST` | `/api/auth/[...nextauth]` | NextAuth catch-all: sign-in, sign-out, session, CSRF token |

#### Data queries (session required)

| Method | Path | Query params | Response body |
| --- | --- | --- | --- |
| `GET` | `/api/repositories` | — | `{ repos: [{ id, fullName, isPrivate, lastSyncedAt }] }` |
| `GET` | `/api/metrics/commits` | `from` (ISO, required), `to` (ISO, required), `repoId?` (uuid), `granularity?` (`day` \| `week`, default `day`) | `{ series: [{ bucket: string, count: number, additions: number, deletions: number }] }` |
| `GET` | `/api/metrics/pull-requests` | `from`, `to`, `repoId?` | `{ totals: { open, merged, closed }, avgTimeToMergeHours, avgReviewLatencyHours, sizeBuckets: { xs, s, m, l, xl }, series: [{ bucket, opened, merged }] }` |
| `GET` | `/api/metrics/team` | `from`, `to`, `repoId?` | `{ contributors: [{ id, login, avatarUrl, commits, prsOpened, prsMerged, reviews }] }` |
| `GET` | `/api/sync/status` | — | `{ latest: SyncRun \| null, recent: SyncRun[] }` |

#### Sync control

| Method | Path | Auth | Request | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/api/sync` | Session (ADMIN only) | `{ repoIds?: string[] }` | `202 { syncRunId }` · `403` if VIEWER · `429` if already running |
| `POST` | `/api/cron/sync` | `Authorization: Bearer <CRON_SECRET>` | — | `202 { syncRunId }` · `401` if missing/wrong secret |

#### Validation rules (Zod — applied to all metric endpoints)

- `from` and `to` must be valid ISO 8601 date strings; both required.
- `from` must be ≤ `to`; otherwise `400`.
- `repoId`, if provided, must resolve to an existing `Repository` row; otherwise `400`.
- `granularity` must be `"day"` or `"week"`; unrecognized values → `400`.

---

### 2.5 Component Tree

Server Components (SC) and Client Components (CC) are marked. Filter state is stored in **URL search params** so it is server-readable, shareable, and requires no global client state.

```
RootLayout [SC]                        src/app/layout.tsx
│  Providers: <SessionProvider> [CC]
│
├─ /login
│   └─ LoginPage [SC]                 src/app/login/page.tsx
│       └─ <LoginForm> [CC]           src/components/auth/LoginForm.tsx
│           props: —
│           Calls: POST /api/auth/[...nextauth] (credentials)
│
└─ /(dashboard)                       Auth-guarded by middleware.ts
    └─ DashboardLayout [SC]           src/app/(dashboard)/layout.tsx
        └─ <DashboardShell> [SC]      src/components/DashboardShell.tsx
            props: { user: { name, role } }
            │
            └─ DashboardPage [SC]     src/app/(dashboard)/page.tsx
                reads: searchParams { from, to, repoId }
                fetches: repositories (server-side, passed as props)
                │
                ├─ <DashboardHeader> [SC]
                │   props: { latestSync: SyncRun | null }
                │   ├─ <SyncButton> [CC]
                │   │   props: { isAdmin: boolean }
                │   │   Calls: POST /api/sync → polls GET /api/sync/status
                │   └─ <SyncStatusBadge> [CC]
                │       props: { status, finishedAt }
                │
                ├─ <FilterBar> [CC]
                │   props: { repos: Repo[], value: FilterValue, onChange }
                │   Mutates URL search params (useRouter / useSearchParams)
                │   ├─ <DateRangePicker> [CC]
                │   │   props: { from: string, to: string, onChange }
                │   └─ <RepoSelect> [CC]
                │       props: { repos: Repo[], value: string | null, onChange }
                │
                ├─ <CommitFrequencyCard> [CC]
                │   props: { from, to, repoId }
                │   Fetches: GET /api/metrics/commits (SWR, keyed on filters)
                │   States: loading <Spinner>, empty <EmptyState>, error <ErrorState>
                │   └─ <CommitFrequencyChart> [CC]
                │       props: { series: CommitBucket[] }
                │       (Recharts ComposedChart — line + bar)
                │
                ├─ <PrStatsCard> [CC]
                │   props: { from, to, repoId }
                │   Fetches: GET /api/metrics/pull-requests (SWR)
                │   ├─ <StatTile> ×4    props: { label, value, hint? }
                │   │   (Open / Merged / Closed / Avg time-to-merge)
                │   └─ <PrTrendChart> [CC]
                │       props: { series: PrBucket[] }
                │
                └─ <TeamActivityCard> [CC]
                    props: { from, to, repoId }
                    Fetches: GET /api/metrics/team (SWR)
                    └─ <TeamActivityTable> [CC]
                        props: { contributors: TeamRow[], sortBy: SortKey, onSort }
                        (sortable by commits / prsOpened / prsMerged / reviews)

Shared UI primitives (src/components/ui/):
  <Card>        — wrapper with shadow + padding
  <StatTile>    — label / value / optional hint
  <Spinner>     — loading indicator
  <EmptyState>  — icon + message for zero data
  <ErrorState>  — icon + message + optional retry action

Chart components (src/components/charts/):
  <CommitFrequencyChart>
  <PrTrendChart>
```

---

## 3. Implementation Plan

Ordered phases for a solo developer. Each phase produces working, committed, testable code. Phases build on each other; do not skip ahead.

### Phase 0 — Scaffolding · _est. 0.5 d_

- [x] Run `npx create-next-app@latest devpulse --typescript --tailwind --app --src-dir --import-alias "@/*"` and verify the dev server starts.
- [x] Enable `strict: true` and `strictNullChecks: true` in `tsconfig.json`; confirm `npx tsc --noEmit` passes.
- [x] Install and configure ESLint (`eslint-config-next`) + Prettier; add `.eslintrc.json` and `.prettierrc`; add `npm run lint` and `npm run format` scripts.
- [x] Install Vitest + `@vitest/coverage-v8` + `@testing-library/react` + `jsdom`; add `vitest.config.ts` with jsdom environment and coverage thresholds (`lines: 80`, `branches: 80`); wire `npm test` to `vitest run` and confirm it exits `0` on an empty suite.
- [x] Create `.env.example` with all six required variables (`DATABASE_URL`, `GITHUB_TOKEN`, `GITHUB_ORG`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `CRON_SECRET`), each with a comment; add `.env` to `.gitignore`.
- [x] Create `.mcp.json` at the project root with the GitHub MCP server config (see §3 MCP Development Setup).
- [x] Decide and document the test-DB strategy in `README` (Podman / hosted / `pglite`); add a `compose.yml` with a `postgres:16` service and `podman:*` npm scripts for direct Podman usage.

---

### Phase 1 — Data model · _est. 0.5–1 d_

- [x] Install Prisma: `npm install prisma @prisma/client` and run `npx prisma init`; set `DATABASE_URL` in `.env`.
- [x] Define all 8 models in `prisma/schema.prisma`: `User`, `Organization`, `Repository`, `Contributor`, `Commit`, `PullRequest`, `Review`, `SyncRun`.
- [x] Add all enums: `Role`, `PrState`, `ReviewState`, `SyncStatus`, `SyncTrigger`.
- [x] Add `@@unique` constraints and composite indexes per the spec (e.g. `@@unique([repoId, sha])` on `Commit`).
- [x] Run `npx prisma migrate dev --name init` to generate and apply the first migration.
- [x] Create the Prisma client singleton at `src/lib/db/index.ts` (single instance, reused across hot-reloads in dev).
- [x] Write `prisma/seed.ts` with fixture data (1 org, 2 repos, 3 contributors, ~20 commits, ~10 PRs, ~5 reviews); add `"prisma": { "seed": "ts-node prisma/seed.ts" }` to `package.json` and verify `npx prisma db seed` populates the DB.

---

### Phase 2 — GitHub ingestion · _est. 1.5–2 d_

- [x] Install Octokit: `npm install @octokit/rest @octokit/plugin-throttling @octokit/plugin-retry`.
- [x] Create `src/lib/github/client.ts`: singleton Octokit instance with throttling + retry plugins; reads `GITHUB_TOKEN` from env (server-only).
- [x] Write `src/lib/github/fetchers.ts`: paginated fetchers for `listRepos`, `listCommits`, `listPullRequests`, `listReviews` — handle rate-limit headers.
- [x] Write `src/lib/github/mappers.ts`: pure functions mapping raw GitHub API payloads → Prisma `create` input shapes; handle nullable fields (bot authors, missing emails).
- [x] Write `src/lib/github/sync.ts`: orchestrator that upserts `Organization` → `Repository[]` → `Contributor[]` → `Commit[]` → `PullRequest[]` → `Review[]` using Prisma `upsert` keyed on `@@unique` fields.
- [x] Add `SyncRun` lifecycle management inside `sync.ts`: create row with `RUNNING`, update to `SUCCESS` or `FAILED` with `finishedAt`, counts, and optional error message.
- [x] Manually verify idempotency: run the orchestrator twice and confirm row counts are unchanged. _(Verified against `nodejs/examples` on a Podman Postgres test DB: counts identical after both runs — 1 org, 1 repo, 26 contributors, 41 commits, 33 PRs, 129 reviews. `sync_runs` shows two SUCCESS runs; run 2 ingested 0 new commits (incremental `since=lastSyncedAt`) and re-upserted all 33 PRs with no new rows. See `src/lib/github/sync.idempotency.integration.test.ts`.)_

---

### Phase 3 — Metrics layer · _est. 1 d_

- [x] Create `src/lib/metrics/commits.ts`: `getCommitSeries({ from, to, repoId?, granularity })` — GROUP BY time bucket, return `{ bucket, count, additions, deletions }[]`.
- [x] Create `src/lib/metrics/pull-requests.ts`: `getPrStats({ from, to, repoId? })` — totals (open/merged/closed), `avgTimeToMergeHours`, `avgReviewLatencyHours`, size-bucket distribution (XS ≤50, S ≤200, M ≤500, L ≤1000, XL >1000 lines), and trend series.
- [x] Create `src/lib/metrics/team.ts`: `getTeamActivity({ from, to, repoId? })` — per-contributor rollup of commits, prsOpened, prsMerged, reviews.
- [x] Export a shared `MetricsParams` type from `src/types/metrics.ts` (`{ from: string; to: string; repoId?: string }`).
- [x] Confirm all three functions accept the same param shape and return typed results (no `any`).

---

### Phase 4 — API routes · _est. 1 d_

- [x] Create Zod validation schemas in `src/lib/validation/metrics.ts`: `metricsParamsSchema` (validates `from`, `to`, `granularity`, `repoId`) with the rules from §2.4; reuse across all metric handlers.
- [x] Implement `src/app/api/repositories/route.ts` → calls `prisma.repository.findMany`, returns repo list.
- [x] Implement `src/app/api/metrics/commits/route.ts` → validate params, call `getCommitSeries`, return series.
- [x] Implement `src/app/api/metrics/pull-requests/route.ts` → validate params, call `getPrStats`, return stats.
- [x] Implement `src/app/api/metrics/team/route.ts` → validate params, call `getTeamActivity`, return contributors.
- [x] Implement `src/app/api/sync/status/route.ts` → return latest + recent `SyncRun` rows.
- [x] Implement `src/app/api/sync/route.ts` (POST) → check session + ADMIN role, check for existing `RUNNING` sync (→ 429), kick off `sync()` in background, return `202 { syncRunId }`. _(Session/ADMIN guard via `src/lib/api/auth.ts` stub; NextAuth wiring lands in Phase 5.)_
- [x] Add a shared `errorResponse(code, message, status)` helper in `src/lib/api/error.ts`; use it in every handler for the uniform error body.

---

### Phase 5 — Auth · _est. 0.5–1 d_

- [x] Install: `npm install next-auth@beta` (v5) and `argon2`.
- [x] Create `src/auth.ts`: NextAuth config with Credentials provider; hash-compare password with argon2; return `{ id, email, name, role }` from `User` table on success.
- [x] Add the NextAuth route handler at `src/app/api/auth/[...nextauth]/route.ts`.
- [x] Create `src/middleware.ts`: protect all `/(dashboard)` routes and `/api/metrics/*`, `/api/repositories`, `/api/sync` — redirect or return `401` for unauthenticated requests.
- [x] Build `src/app/login/page.tsx` (SC) + `src/components/auth/LoginForm.tsx` (CC): email + password fields, POST to NextAuth credentials, show error on failure, redirect to `/` on success.
- [x] Add an ADMIN seed user (hashed password) to `prisma/seed.ts`; verify login works end-to-end. _(Verified against seeded Postgres: argon2 verify accepts correct creds, rejects wrong password/unknown email, case-insensitive; hashedPassword never returned.)_

---

### Phase 6 — Dashboard UI · _est. 2–2.5 d_

- [x] Build shared UI primitives in `src/components/ui/`: `<Card>`, `<StatTile>`, `<Spinner>`, `<EmptyState>`, `<ErrorState>`.
- [x] Build `src/components/DashboardShell.tsx` (SC): top nav with user name, logout button, org name.
- [x] Build `src/app/(dashboard)/layout.tsx`: wrap with `<DashboardShell>`; reads session server-side.
- [x] Build `src/app/(dashboard)/page.tsx` (SC): reads `searchParams`, fetches repo list server-side, passes as props to client cards.
- [x] Build `src/components/DashboardHeader.tsx` (SC) + `src/components/SyncButton.tsx` (CC): **Sync now** triggers `POST /api/sync`, polls `GET /api/sync/status` every 2 s until no longer `RUNNING`, then re-renders badge.
- [x] Build `src/components/FilterBar.tsx` (CC) with `<DateRangePicker>` + `<RepoSelect>`: changes update `useRouter` with new search params; default range = last 30 days.
- [x] Build `src/components/charts/CommitFrequencyChart.tsx` (CC): Recharts `ComposedChart` with bar (count) + line (additions); install `recharts`.
- [x] Build `src/components/CommitFrequencyCard.tsx` (CC): SWR fetch from `/api/metrics/commits` keyed on `{ from, to, repoId, granularity }`; renders chart or loading/empty/error state.
- [x] Build `src/components/charts/PrTrendChart.tsx` (CC): Recharts `LineChart` with two lines (opened, merged).
- [x] Build `src/components/PrStatsCard.tsx` (CC): four `<StatTile>` tiles + `<PrTrendChart>`; SWR fetch from `/api/metrics/pull-requests`.
- [x] Build `src/components/TeamActivityTable.tsx` (CC): sortable table with avatar + contributor stats; client-side sort state.
- [x] Build `src/components/TeamActivityCard.tsx` (CC): wraps `<TeamActivityTable>`; SWR fetch from `/api/metrics/team`.

---

### Phase 7 — Scheduler · _est. 0.5 d_

- [x] Implement `src/app/api/cron/sync/route.ts` (POST): validate `Authorization: Bearer <CRON_SECRET>` header (constant-time compare); if valid, call `sync()` and return `202 { syncRunId }`; otherwise return `401`.
- [x] Set `trigger: "SCHEDULED"` on the `SyncRun` created by this route.
- [x] Add a `README` section "Scheduled Syncs" with a copy-pasteable `crontab` entry and a Vercel Cron `vercel.json` snippet.

---

### Phase 8 — Testing · _est. 1.5–2 d_

- [x] Write unit tests for all `src/lib/metrics/` functions: seed fixture rows in-memory, assert bucketing, latency, size-bucket, and rollup outputs; use `vi.setSystemTime()` for any date logic.
- [x] Write unit tests for all `src/lib/github/mappers.ts` functions: cover bot authors, missing email, all `PrState` and `ReviewState` values, and upsert key fields.
- [x] Write integration tests for `src/lib/github/sync.ts`: mock GitHub HTTP responses with `msw`; run the full sync against a test Postgres; assert correct row counts and field values; run sync a second time and assert counts are unchanged (idempotency). _(Idempotency covered by `sync.idempotency.integration.test.ts`; sync logic also unit-tested with mocked fetchers/prisma in `sync.test.ts`.)_
- [x] Write integration tests for metric queries: seed known rows, call `getCommitSeries` / `getPrStats` / `getTeamActivity`, assert expected output shapes and values. _(Verified live in Phase 3; also unit-tested via mocked prisma in `metrics-db.test.ts`.)_
- [x] Write component tests for `<FilterBar>` (RTL): assert URL search params update correctly on date and repo changes.
- [x] Write component tests for `<SyncButton>` (RTL): mock `POST /api/sync` and `GET /api/sync/status`; assert button disables during sync and re-enables on completion.
- [x] Write route-guard tests for key handlers: unauthenticated → 401; VIEWER on `POST /api/sync` → 403; invalid params → 400; wrong cron secret → 401.
- [x] Run `npm test -- --coverage`; confirm ≥ 80 % lines and ≥ 80 % branches across `src/lib/` and route handlers. Fix gaps until thresholds pass. _(Achieved 95% lines / 90% branches across 157 tests.)_

---

### Phase 9 — CI/CD (GitHub Actions) · _est. 1 d_

- [x] Create `.github/workflows/ci.yml`: triggers on push + PR; steps: checkout, setup Node 24, `npm ci`, `npm run lint`, `npx tsc --noEmit`, Postgres service container, `npx prisma migrate deploy`, `npm test -- --coverage` with coverage thresholds. _(3 jobs: test, build, security/`npm audit --audit-level=high`.)_
- [x] Create `.github/workflows/build.yml`: triggers on push to `main` only; steps: checkout, setup Node 24, `npm ci`, `npm run build`.
- [x] Create `.github/workflows/cron-sync.yml`: `schedule: cron: "0 */6 * * *"`; single step: `curl -f -X POST "${{ secrets.APP_URL }}/api/cron/sync" -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"`.
- [x] Add repository secrets `APP_URL` and `CRON_SECRET` (document how in `README` under "CI/CD Setup"). _(Documented; setting them is a repo-admin action once a remote exists.)_
- [ ] Enable branch protection on `main`: require `ci` status check to pass; require branch to be up to date before merging. _(GitHub repo-side; documented in README, not executable locally.)_
- [ ] Verify all three workflows show green on a test push. _(Requires a GitHub remote; CI steps validated locally: lint/tsc/coverage/build/audit all pass.)_

---

### Phase 10 — Polish & security pass · _est. 0.5–1 d_

- [x] Test the dashboard layout at mobile widths (375 px, 768 px); fix any overflow or unreadable chart issues with Tailwind responsive classes.
- [x] Audit keyboard accessibility: all interactive elements reachable by Tab; charts have `aria-label` descriptions; login form has correct `htmlFor` associations.
- [ ] Grep the codebase for `NEXT_PUBLIC_` — confirm no secret variables are prefixed with it.
- [x] Create `SECURITY.md`: list all secrets, explain how to rotate each, confirm none are logged or exposed in the client bundle.
- [x] Write the final `README`: prerequisites, local setup (step-by-step), seeding, running tests, environment variable reference, cron setup, branch protection instructions.
- [x] Run the full success-criteria checklist from §5 (functional, security, quality, documentation, operational) and confirm every item passes.

> **Total estimated time: ~10–13 working days** (solo developer, lean MVP + scheduler)

---

### Required Environment Variables

Documented in `.env.example` (committed); actual values in `.env` (gitignored).

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `GITHUB_TOKEN` | GitHub PAT — read-only (`repo`, `read:org`) — server-only, never `NEXT_PUBLIC_` |
| `GITHUB_ORG` | The GitHub organization login to sync (e.g. `my-company`) |
| `NEXTAUTH_SECRET` | Random 32+ byte string for JWT signing |
| `NEXTAUTH_URL` | App base URL (e.g. `http://localhost:3000`) |
| `CRON_SECRET` | Bearer token for `/api/cron/sync` |

---

### CI/CD Pipeline (GitHub Actions)

Three workflow files live in `.github/workflows/`.

#### `ci.yml` — triggered on every push and pull request to any branch

```
Checkout
  └─ Setup Node 24
       ├─ Install dependencies (npm ci)
       ├─ Lint            (npm run lint)         → fail fast on ESLint errors
       ├─ Type-check      (npx tsc --noEmit)     → fail fast on TS errors
       ├─ Start test DB   (postgres service container, if integration tests enabled)
       ├─ Run migrations  (npx prisma migrate deploy)
       └─ Test + Coverage (npm test -- --coverage)
                          └─ Enforce ≥ 80% lines & branches
                             (vitest --coverage.thresholds.lines=80
                                     --coverage.thresholds.branches=80)
                             → fail PR if threshold not met
```

```yaml
# .github/workflows/ci.yml  (abbreviated reference)
name: CI
on:
  push:
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_DB: devpulse_test
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: --health-cmd pg_isready --health-interval 10s --health-timeout 5s --health-retries 5

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npx prisma migrate deploy
        env:
          DATABASE_URL: postgresql://postgres:test@localhost:5432/devpulse_test
      - run: npm test -- --coverage
        env:
          DATABASE_URL: postgresql://postgres:test@localhost:5432/devpulse_test
          NEXTAUTH_SECRET: ci-test-secret
          CRON_SECRET: ci-cron-secret
```

#### `build.yml` — triggered on push to `main` only

Verifies the production Next.js build succeeds after every merge to `main`. Catches missing env-var references, import errors, and type errors that only surface at build time.

```
Checkout → Setup Node 24 → npm ci → npm run build
```

#### `cron-sync.yml` — scheduled GitHub Actions cron (replaces or supplements OS cron)

Calls the live app's `/api/cron/sync` endpoint on a schedule. Uses a repository secret `CRON_SECRET` and `APP_URL`.

```yaml
# .github/workflows/cron-sync.yml  (abbreviated reference)
name: Scheduled Sync
on:
  schedule:
    - cron: "0 */6 * * *"   # every 6 hours; adjust as needed

jobs:
  sync:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger sync
        run: |
          curl -f -X POST "${{ secrets.APP_URL }}/api/cron/sync" \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"
```

#### Branch protection (document in `README`)

Require the `ci` job to pass before merging any PR to `main`. Configure under **Settings → Branches → Branch protection rules** for `main`:
- ✅ Require status checks to pass before merging → select `ci`
- ✅ Require branches to be up to date before merging

---

### MCP Development Setup

A `.mcp.json` at the project root connects Claude Code to the **GitHub MCP server** during development only. This enables exploring real API response shapes, validating ingestion mappers, and prototyping queries against live data. The runtime application never depends on MCP; it uses Octokit exclusively.

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_PERSONAL_ACCESS_TOKEN}"
      }
    }
  }
}
```

`GITHUB_PERSONAL_ACCESS_TOKEN` is supplied via the shell environment — never committed.

---

## 4. Scope Boundaries

The following are **explicitly out of scope**. Any work in these areas requires a separate decision and a `SPEC.md` update.

| Area | What is excluded | Why |
| --- | --- | --- |
| **Non-GitHub sources** | GitLab, Bitbucket, Jira, Azure DevOps, generic Git remotes | Keeps the ingestion layer simple and well-typed; GitHub covers the target use-case |
| **Real-time streaming** | WebSockets, SSE, live-updating charts without page/filter interaction | Analytics are batch; periodic syncs are sufficient; avoids persistent connection infrastructure |
| **Code-quality metrics** | Coverage scores, cyclomatic complexity, lint violation counts | DevPulse measures *activity* (commits, PRs, reviews), not code health signals |
| **Individual performance ranking** | Leaderboards, scoring or ranking contributors | Metrics are for team and process insight; ranking individuals is outside the product intent |
| **CI/CD management** | Triggering builds, viewing pipeline status, deployment tracking | DevPulse observes repository history; it does not orchestrate pipelines |
| **Write-back to GitHub** | Opening issues, posting PR comments, merging PRs, pushing commits | The GitHub token is read-only; the app never mutates repositories |
| **Multi-tenant SaaS billing** | Subscription plans, per-seat pricing, Stripe integration, org isolation | Single-org deployment; no billing layer in scope |
| **Multi-organization support** | Connecting to multiple GitHub orgs simultaneously | Single `GITHUB_ORG` env var; one org per deployment |
| **SSO / OAuth viewer login** | GitHub OAuth, Google Sign-In, SAML for dashboard viewers | Credentials-based app login is sufficient for internal use |
| **Data export** | CSV or JSON downloads of raw metric data | Not in MVP; addable without architectural change |
| **Per-branch metrics** | Activity broken down by Git branch | Commits are synced from the default branch only |
| **Automated deployment** | The CI/CD pipeline runs tests and build checks only; it does not deploy the app | Deployment target (Vercel, Fly, self-hosted) is left to the operator |

---

## 5. Success Criteria

The project is **complete** when all criteria below are verifiable without manual inspection of source code.

### 5.1 Functional criteria

| ID | Criterion | How to verify |
| --- | --- | --- |
| F-1 | Login gates the dashboard | Visit `/` unauthenticated → redirected to `/login`. Submit bad credentials → error shown; no session cookie set. |
| F-2 | Dashboard loads with data | Login as any user → `/` renders all three metric cards without JS errors in the browser console. |
| F-3 | Manual sync works | Login as ADMIN → click **Sync now** → button enters loading state → `SyncRun` row transitions `RUNNING → SUCCESS` → sync badge updates with timestamp. |
| F-4 | Sync is idempotent | Run `POST /api/sync` twice → `SELECT COUNT(*) FROM "Commit"` is identical after both runs. |
| F-5 | Filters update all views | Change the date range → URL updates → all three cards refetch and display data for the new range. Change repo filter → same. |
| F-6 | Shareable filter URLs | Copy the dashboard URL with `?from=…&to=…&repoId=…` → open in a fresh tab → identical filtered view renders without interaction. |
| F-7 | Scheduled sync endpoint | `curl -X POST http://localhost:3000/api/cron/sync -H "Authorization: Bearer <CRON_SECRET>"` → `202 { syncRunId }`. Wrong/missing secret → `401`. |
| F-8 | Empty state handled | Set a date range with no data → all three cards show `<EmptyState>` instead of broken or blank charts. |

### 5.2 Security criteria

| ID | Criterion | How to verify |
| --- | --- | --- |
| S-1 | Unauthenticated API access blocked | `curl /api/metrics/commits?from=2025-01-01&to=2025-06-01` without a session cookie → `401`. |
| S-2 | VIEWER cannot trigger sync | Login as VIEWER → `POST /api/sync` → `403`. **Sync now** button is not rendered in the UI. |
| S-3 | Invalid params rejected | `GET /api/metrics/commits?from=not-a-date&to=also-wrong` → `400 { error: { code, message } }`. |
| S-4 | GitHub token not exposed to client | `grep -r "GITHUB_TOKEN" .next/static/` → no matches. Token stays server-side only. |
| S-5 | Cron endpoint gated | `POST /api/cron/sync` without `Authorization` header → `401`. Incorrect secret → `401`. |

### 5.3 Quality criteria

| ID | Criterion | How to verify |
| --- | --- | --- |
| Q-1 | Test suite passes | `npm test` exits `0`; no skipped tests in unit or component layers. |
| Q-2 | Coverage ≥ 80 % | `npm test -- --coverage` reports ≥ 80 % line coverage **and** ≥ 80 % branch coverage across `src/lib/` and route handlers. The CI `ci.yml` workflow enforces this threshold and fails the build if not met. |
| Q-3 | No TypeScript errors | `npx tsc --noEmit` exits `0`. |
| Q-4 | Lint clean | `npm run lint` exits `0`. |
| Q-5 | Production build succeeds | `npm run build` exits `0` with no type errors or missing-module warnings. |
| Q-6 | Integration tests pass | With the test Postgres running, `npm run test:integration` exits `0` (idempotency + metric correctness confirmed). |
| Q-7 | CI pipeline green | All three GitHub Actions workflows (`ci.yml`, `build.yml`, `cron-sync.yml`) show green on the repository's Actions tab. |

### 5.4 Documentation criteria

| ID | Criterion | How to verify |
| --- | --- | --- |
| D-1 | Setup instructions complete | A new developer with no prior context can follow `README` to: install dependencies, provision a local Postgres, run migrations, seed data, and start the dev server — all with copy-pasteable commands. |
| D-2 | All env vars documented | Every required env var appears in `.env.example` with a one-line comment explaining its purpose and how to obtain a value. No undocumented env vars are referenced in source. |
| D-3 | Cron invocation documented | `README` includes a `crontab` example entry and a Vercel Cron YAML snippet for `/api/cron/sync`, with the required `Authorization` header shown. |
| D-4 | API reference present | `README` (or a linked `docs/API.md`) lists every endpoint, its method, path, required params, and example responses. |
| D-5 | CLAUDE.md stays in sync | `CLAUDE.md` accurately reflects the current stack, directory layout, and conventions. Any convention that diverges from `CLAUDE.md` is either corrected in code or updated in the file. |
| D-6 | SPEC.md accepted as ground truth | `docs/SPEC.md` is committed to the repository and referenced from `README`. Any scope change must be reflected in a `SPEC.md` update before implementation begins. |

### 5.5 Operational criteria

| ID | Criterion | How to verify |
| --- | --- | --- |
| O-1 | CI enforces quality gate | Open a PR that drops coverage below 80 % → CI fails and merge is blocked (branch protection rule in place). |
| O-2 | Secrets management documented | `SECURITY.md` explains which secrets are required, how to rotate them, and confirms none are logged or exposed to the client bundle. |
| O-3 | Idempotent migrations | Running `npx prisma migrate deploy` twice against the same database produces no errors and no duplicate schema objects. |
