/**
 * src/lib/github/sync.idempotency.integration.test.ts
 *
 * Verifies that running the ingestion sync twice produces no duplicate rows
 * (Phase 2 idempotency requirement, SPEC §2.3).
 *
 * Requires:
 *   - A live Postgres test database (DATABASE_URL set by the runner).
 *   - A valid GITHUB_TOKEN in the environment.
 *
 * Target: the public `nodejs/examples` repository (small: ~41 commits, ~33 PRs).
 *
 * This file only runs under the integration config:
 *   npm run test:integration
 */

import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/db";
import { runSync } from "./sync";

const ORG = "nodejs";
const REPO_FULL_NAME = "nodejs/examples";

interface RowCounts {
  organizations: number;
  repositories: number;
  contributors: number;
  commits: number;
  pullRequests: number;
  reviews: number;
}

async function countRows(): Promise<RowCounts> {
  const [organizations, repositories, contributors, commits, pullRequests, reviews] =
    await Promise.all([
      prisma.organization.count(),
      prisma.repository.count(),
      prisma.contributor.count(),
      prisma.commit.count(),
      prisma.pullRequest.count(),
      prisma.review.count(),
    ]);
  return { organizations, repositories, contributors, commits, pullRequests, reviews };
}

describe("GitHub sync idempotency", () => {
  beforeAll(() => {
    if (!process.env["GITHUB_TOKEN"]) {
      throw new Error("GITHUB_TOKEN must be set for the integration test.");
    }
  });

  it(
    "produces identical row counts when run twice",
    async () => {
      // ── First sync ──────────────────────────────────────────────────────────
      const first = await runSync({ org: ORG, repoFullNames: [REPO_FULL_NAME] });
      const countsAfterFirst = await countRows();

      console.log("After 1st sync:", JSON.stringify(countsAfterFirst));
      console.log("1st result:", JSON.stringify(first));

      // Sanity: we actually ingested something.
      expect(countsAfterFirst.repositories).toBe(1);
      expect(countsAfterFirst.commits).toBeGreaterThan(0);
      expect(countsAfterFirst.pullRequests).toBeGreaterThan(0);

      // ── Second sync ─────────────────────────────────────────────────────────
      const second = await runSync({ org: ORG, repoFullNames: [REPO_FULL_NAME] });
      const countsAfterSecond = await countRows();

      console.log("After 2nd sync:", JSON.stringify(countsAfterSecond));
      console.log("2nd result:", JSON.stringify(second));

      // ── Idempotency assertions ────────────────────────────────────────────────
      // The core guarantee: GitHub-data row counts are unchanged after a 2nd run.
      expect(countsAfterSecond.organizations).toBe(countsAfterFirst.organizations);
      expect(countsAfterSecond.repositories).toBe(countsAfterFirst.repositories);
      expect(countsAfterSecond.contributors).toBe(countsAfterFirst.contributors);
      expect(countsAfterSecond.commits).toBe(countsAfterFirst.commits);
      expect(countsAfterSecond.pullRequests).toBe(countsAfterFirst.pullRequests);
      expect(countsAfterSecond.reviews).toBe(countsAfterFirst.reviews);

      // PRs have no incremental filter, so the 2nd run re-processes the same set.
      expect(second.prsIngested).toBe(first.prsIngested);

      // Commits ARE incremental (fetched since lastSyncedAt), so the 2nd run
      // legitimately processes fewer — but must never exceed the first.
      expect(second.commitsIngested).toBeLessThanOrEqual(first.commitsIngested);
    },
    300_000,
  );
});
