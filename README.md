# DevPulse

A developer analytics dashboard that connects to GitHub repositories and visualizes engineering activity over time — commit frequency, PR stats, and team activity.

Single Next.js 16 app: GitHub data is ingested into PostgreSQL, aggregated in service functions, and read back by an authenticated dashboard. Read-only against GitHub; periodic sync, no live streaming.

---

## Quick Start (< 5 min)

Prereqs: Node 24, Podman (or local Postgres). Then:

```bash
git clone <repo-url> && cd devpulse
npm install
cp .env.example .env                    # set GITHUB_TOKEN, GITHUB_ORG, AUTH_SECRET
npm run podman:db:start                 # Postgres 16 on :5432
npx prisma migrate dev                  # create tables
npx prisma db seed                      # admin@devpulse.local / devpulse-admin
npm run dev                             # http://localhost:3000
```

Log in with the seeded admin, click **Sync now** to pull data, and the dashboard fills in. Generate `AUTH_SECRET` with `openssl rand -base64 32`.

---

## Architecture

```
                ┌──────────────┐
   GitHub REST  │   Octokit    │  server-only, read-only (GITHUB_TOKEN)
   ───────────► │  lib/github  │  fetchers → mappers → idempotent upserts
                └──────┬───────┘
                       ▼
                ┌──────────────┐   Prisma 7 + pg adapter (lazy singleton)
                │  PostgreSQL  │   org · repos · commits · PRs · reviews · sync_runs
                └──────┬───────┘
                       ▼
                ┌──────────────┐   pure aggregators (testable) + thin queries
                │ lib/metrics  │   commits · pull-requests · team
                └──────┬───────┘
                       ▼
   Route handlers  /api/metrics/* · /api/repositories · /api/sync · /api/cron/sync
   (Zod + NextAuth guards + rate limit)
                       ▼
   Dashboard (RSC) ── FilterBar/cards (client) ── SWR ── Recharts
   auth: NextAuth v5 (Credentials + argon2, JWT) · middleware gate + per-route guard
```

| Layer | Tech |
| --- | --- |
| Framework | Next.js 16 (App Router) · TypeScript strict |
| DB / ORM | PostgreSQL 16 · Prisma 7 (`@prisma/adapter-pg`) |
| Auth | NextAuth v5 (Credentials + argon2, JWT) |
| GitHub | Octokit (throttle + retry) | 
| UI | Tailwind v4 · Recharts · SWR |
| Test/CI | Vitest (80% gate) · GitHub Actions |

Full endpoint reference: [`docs/API.md`](./docs/API.md). Conventions: [`CLAUDE.md`](./CLAUDE.md). Spec: [`docs/SPEC.md`](./docs/SPEC.md).

---

## Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | 24.x |
| npm | 10.x |
| PostgreSQL | 16.x (or Podman) |
| Git | any recent |

---

## Local Setup

### 1. Clone and install

```bash
git clone <repo-url>
cd devpulse
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in all values. See the comments in `.env.example` for guidance on each variable.

### 3. Start PostgreSQL

**Option A — Podman (recommended)**

```bash
npm run podman:db:start
```

This starts a Postgres 16 container (`devpulse_db`) on `localhost:5432` with database `devpulse`, user `postgres`, password `postgres`. Data is persisted in the `devpulse_pgdata` named volume.

To stop and remove the container:

```bash
npm run podman:db:stop
```

**Option B — Local Postgres**

Create a database manually and set `DATABASE_URL` in your `.env` accordingly.

### 4. Run database migrations

```bash
npx prisma migrate dev
```

### 5. Seed development data

```bash
npx prisma db seed
```

### 6. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The dashboard is at `/` (requires login). Default ADMIN credentials are created by the seed script — see `prisma/seed.ts`.

---

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start dev server with hot reload |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint (zero warnings policy) |
| `npm run lint:fix` | Run ESLint and auto-fix |
| `npm run format` | Format all files with Prettier |
| `npm run format:check` | Check formatting without writing |
| `npm test` | Run unit + component tests |
| `npm run test:coverage` | Run tests with coverage report |
| `npm run test:integration` | Run integration tests (requires test DB) |
| `npm run podman:db:start` | Start the dev Postgres container on port 5432 |
| `npm run podman:db:stop` | Stop and remove the dev Postgres container |
| `npm run podman:db:test:start` | Start the test Postgres container on port 5433 |
| `npm run podman:db:test:stop` | Stop and remove the test Postgres container |

---

## Testing

### Unit and component tests (no database required)

```bash
npm test
```

Tests live co-located with source as `*.test.ts(x)`. Coverage thresholds are 80 % lines and branches across `src/lib/` and route handlers.

### Integration tests (requires PostgreSQL)

Integration tests run the full ingestion pipeline against a real (disposable) Postgres instance with GitHub HTTP mocked via `msw`.

**Using Podman:**

```bash
npm run podman:db:test:start
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/devpulse_test \
  npx prisma migrate deploy
npm run test:integration
# When done:
npm run podman:db:test:stop
```

**Using a hosted/local DB:** Set `DATABASE_URL` to point at your test database, run migrations, then run `npm run test:integration`.

### Test database strategy

Three options are supported:

| Option | How | When to use |
| --- | --- | --- |
| **Podman** (default) | `npm run podman:db:test:start` | Local dev with Podman installed |
| **Hosted/local Postgres** | Set `DATABASE_URL` in `.env.test` | CI or when Podman is unavailable |
| **`pglite` (in-process)** | Install `@electric-sql/pglite` and configure `vitest.integration.config.ts` | Zero-infra local dev (slower, not production-equivalent) |

---

## Scheduled Syncs

The `/api/cron/sync` endpoint triggers a data sync and is guarded by a bearer token (`CRON_SECRET`).

### Using crontab (Linux/macOS)

```crontab
# Sync every 6 hours
0 */6 * * * curl -f -X POST https://your-app.com/api/cron/sync \
  -H "Authorization: Bearer YOUR_CRON_SECRET" >> /var/log/devpulse-sync.log 2>&1
```

### Using Vercel Cron

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/sync",
      "schedule": "0 */6 * * *"
    }
  ]
}
```

Set `CRON_SECRET` as a Vercel environment variable and include it in the request via a custom header in a wrapper route, or use the GitHub Actions workflow below.

### Using GitHub Actions

See `.github/workflows/cron-sync.yml`. Set repository secrets `APP_URL` and `CRON_SECRET` under **Settings → Secrets and variables → Actions**.

---

## CI/CD Setup

Three GitHub Actions workflows are included:

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `ci.yml` | Push + PR | Lint, typecheck, test + coverage gate |
| `build.yml` | Push to `main` | Verify production build succeeds |
| `cron-sync.yml` | Scheduled (every 6 h) | Call `/api/cron/sync` on the live app |

**Required repository secrets:** `APP_URL`, `CRON_SECRET`

**Branch protection:** Enable **Settings → Branches → Branch protection rules** for `main`:
- ✅ Require status checks to pass → select `ci`
- ✅ Require branches to be up to date before merging

---

## Project Documentation

| Document | Description |
| --- | --- |
| [`CLAUDE.md`](./CLAUDE.md) | Coding conventions and architecture guide |
| [`docs/API.md`](./docs/API.md) | Endpoint reference with request/response examples |
| [`docs/SPEC.md`](./docs/SPEC.md) | Formal specification — requirements, data model, components, phases |
| [`docs/SECURITY-AUDIT.md`](./docs/SECURITY-AUDIT.md) | Phase 10 security audit and fixes |
