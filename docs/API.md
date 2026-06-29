# DevPulse API Reference

All routes live under `/api`. Responses are JSON. Data and sync endpoints require an authenticated NextAuth session (cookie); the cron endpoint uses a bearer secret. Errors share one shape:

```json
{ "error": { "code": "BAD_REQUEST", "message": "..." } }
```

Codes → status: `BAD_REQUEST` 400 · `UNAUTHENTICATED` 401 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `RATE_LIMITED` 429 · `INTERNAL` 500.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET/POST` | `/api/auth/[...nextauth]` | — | NextAuth sign-in/out, session, CSRF |
| `GET` | `/api/repositories` | session | Synced repo list |
| `GET` | `/api/metrics/commits` | session | Commit-frequency series |
| `GET` | `/api/metrics/pull-requests` | session | PR totals, latency, sizes, trend |
| `GET` | `/api/metrics/team` | session | Per-contributor rollup |
| `GET` | `/api/sync/status` | session | Latest + recent sync runs |
| `POST` | `/api/sync` | ADMIN | Trigger manual sync |
| `POST` | `/api/cron/sync` | bearer | Trigger scheduled sync |

Common metric query params: `from`, `to` (ISO 8601, required, `from ≤ to`), `repoId` (optional; 404 if unknown), `granularity` (`day`\|`week`, default `day`). Bad params → 400; no session → 401.

---

## GET /api/repositories
```jsonc
// 200
{ "repos": [{ "id": "ckl…", "fullName": "acme/alpha", "isPrivate": false, "lastSyncedAt": "2026-06-29T10:00:00.000Z" }] }
```

## GET /api/metrics/commits
`?from=2026-06-01T00:00:00Z&to=2026-06-30T00:00:00Z&granularity=day`
```jsonc
// 200
{ "series": [{ "bucket": "2026-06-10", "count": 12, "additions": 540, "deletions": 80 }] }
```

## GET /api/metrics/pull-requests
```jsonc
// 200
{
  "totals": { "open": 4, "merged": 31, "closed": 3 },
  "avgTimeToMergeHours": 18.5, "avgReviewLatencyHours": 3.2,
  "sizeBuckets": { "xs": 5, "s": 12, "m": 9, "l": 6, "xl": 2 },
  "series": [{ "bucket": "2026-06-10", "opened": 3, "merged": 2 }]
}
```

## GET /api/metrics/team
```jsonc
// 200
{ "contributors": [{ "id": "ckl…", "login": "alice", "avatarUrl": "https://…", "commits": 42, "prsOpened": 8, "prsMerged": 6, "reviews": 15 }] }
```

## GET /api/sync/status
```jsonc
// 200
{ "latest": { "id": "ckl…", "status": "SUCCESS", "trigger": "MANUAL", "startedAt": "…", "finishedAt": "…", "reposSynced": 2, "commitsIngested": 20, "prsIngested": 10, "error": null }, "recent": [] }
```

## POST /api/sync  (ADMIN)
```jsonc
// req body (optional)
{ "repoIds": ["ckl…"] }
// 202
{ "syncRunId": "ckl…" }
```
403 if VIEWER · 429 if a sync is already RUNNING.

## POST /api/cron/sync  (bearer)
```bash
curl -X POST https://app/api/cron/sync -H "Authorization: Bearer $CRON_SECRET"
# 202 { "syncRunId": "ckl…" }
```
401 missing/wrong secret · 429 if running or >10 req/min/IP · records `trigger=SCHEDULED`.
