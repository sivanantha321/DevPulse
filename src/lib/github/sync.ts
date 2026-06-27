/**
 * src/lib/github/sync.ts
 *
 * Ingestion orchestrator. Pulls organisation, repositories, commits, pull
 * requests, and reviews from GitHub and upserts them into Postgres.
 *
 * Guarantees:
 *   - Idempotent: every write is an upsert keyed on a unique constraint
 *     (githubId, or [repoId, sha] / [repoId, number]). Re-running a sync
 *     never creates duplicate rows.
 *   - Audited: each run creates a SyncRun row (RUNNING) that is updated to
 *     SUCCESS or FAILED with counts and a finishedAt timestamp.
 *   - Incremental commits: commits are fetched only since the repository's
 *     lastSyncedAt (full history on the first sync).
 *
 * Order of operations respects foreign keys:
 *   Organization → Repository → Contributor → Commit → PullRequest → Review
 */

import type { Prisma } from "@/generated/prisma/client";
import { SyncStatus, SyncTrigger } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { getGitHubClient, type GitHubClient } from "./client";
import {
  fetchOrganization,
  listCommits,
  listPullRequests,
  listRepositories,
  listReviews,
} from "./fetchers";
import {
  mapCommit,
  mapOrganization,
  mapPullRequest,
  mapRepository,
  mapReview,
  type MappedContributor,
} from "./mappers";

/** Options controlling a sync run. */
export interface SyncOptions {
  /** GitHub organisation login. Defaults to the GITHUB_ORG env var. */
  org?: string;
  /** Restrict the sync to these repository full names (e.g. "acme/alpha"). */
  repoFullNames?: string[];
  /** What triggered the run. Defaults to MANUAL. */
  trigger?: SyncTrigger;
  /** Injected client (mainly for tests). Defaults to the shared singleton. */
  client?: GitHubClient;
}

/** Summary returned on a successful sync. */
export interface SyncResult {
  syncRunId: string;
  reposSynced: number;
  commitsIngested: number;
  prsIngested: number;
}

/**
 * Resolves MappedContributor descriptors to Contributor row ids, caching
 * within a single run to avoid redundant upserts/lookups.
 *
 * - Contributors with a githubId are upserted on that unique key.
 * - Email-only contributors (githubId === null) are matched by email; if no
 *   email either, the descriptor is unusable and resolves to null.
 */
class ContributorResolver {
  private readonly byGithubId = new Map<number, string>();
  private readonly byEmail = new Map<string, string>();

  async resolve(contributor: MappedContributor | null): Promise<string | null> {
    if (!contributor) {
      return null;
    }

    // Linked GitHub account — upsert on githubId.
    if (contributor.githubId !== null) {
      const cached = this.byGithubId.get(contributor.githubId);
      if (cached) {
        return cached;
      }
      const row = await prisma.contributor.upsert({
        where: { githubId: contributor.githubId },
        update: {
          login: contributor.login,
          name: contributor.name,
          email: contributor.email,
          avatarUrl: contributor.avatarUrl,
        },
        create: {
          githubId: contributor.githubId,
          login: contributor.login,
          name: contributor.name,
          email: contributor.email,
          avatarUrl: contributor.avatarUrl,
        },
      });
      this.byGithubId.set(contributor.githubId, row.id);
      return row.id;
    }

    // Email-only author — match on email (githubId is null, can't use unique).
    if (contributor.email) {
      const cached = this.byEmail.get(contributor.email);
      if (cached) {
        return cached;
      }
      const existing = await prisma.contributor.findFirst({
        where: { githubId: null, email: contributor.email },
      });
      const row =
        existing ??
        (await prisma.contributor.create({
          data: {
            githubId: null,
            login: contributor.login,
            name: contributor.name,
            email: contributor.email,
            avatarUrl: contributor.avatarUrl,
          },
        }));
      this.byEmail.set(contributor.email, row.id);
      return row.id;
    }

    // No githubId and no email — cannot identify this contributor.
    return null;
  }
}

/**
 * Runs a full ingestion sync. Always records a SyncRun; rethrows after marking
 * the run FAILED so callers can surface the error.
 */
export async function runSync(options: SyncOptions = {}): Promise<SyncResult> {
  const org = options.org ?? process.env["GITHUB_ORG"];
  if (!org) {
    throw new Error("GITHUB_ORG is not set and no org was provided.");
  }
  const client = options.client ?? getGitHubClient();
  const trigger = options.trigger ?? SyncTrigger.MANUAL;
  const resolver = new ContributorResolver();

  const syncRun = await prisma.syncRun.create({
    data: { status: SyncStatus.RUNNING, trigger },
  });

  let reposSynced = 0;
  let commitsIngested = 0;
  let prsIngested = 0;

  try {
    // ── Organisation ────────────────────────────────────────────────────────
    const rawOrg = await fetchOrganization(client, org);
    const mappedOrg = mapOrganization(rawOrg);
    const orgRow = await prisma.organization.upsert({
      where: { githubId: mappedOrg.githubId },
      update: {
        login: mappedOrg.login,
        name: mappedOrg.name,
        avatarUrl: mappedOrg.avatarUrl,
      },
      create: mappedOrg,
    });

    // ── Repositories ──────────────────────────────────────────────────────────
    let repos = await listRepositories(client, org);
    if (options.repoFullNames && options.repoFullNames.length > 0) {
      const allow = new Set(options.repoFullNames);
      repos = repos.filter((r) => allow.has(r.full_name));
    }

    for (const rawRepo of repos) {
      const mappedRepo = mapRepository(rawRepo);
      const repoRow = await prisma.repository.upsert({
        where: { githubId: mappedRepo.githubId },
        update: {
          orgId: orgRow.id,
          name: mappedRepo.name,
          fullName: mappedRepo.fullName,
          defaultBranch: mappedRepo.defaultBranch,
          isPrivate: mappedRepo.isPrivate,
          githubCreatedAt: mappedRepo.githubCreatedAt,
          pushedAt: mappedRepo.pushedAt,
        },
        create: {
          githubId: mappedRepo.githubId,
          orgId: orgRow.id,
          name: mappedRepo.name,
          fullName: mappedRepo.fullName,
          defaultBranch: mappedRepo.defaultBranch,
          isPrivate: mappedRepo.isPrivate,
          githubCreatedAt: mappedRepo.githubCreatedAt,
          pushedAt: mappedRepo.pushedAt,
        },
      });

      const [owner, repoName] = rawRepo.full_name.split("/");
      if (!owner || !repoName) {
        continue;
      }

      // ── Commits (incremental since lastSyncedAt) ───────────────────────────
      const since = repoRow.lastSyncedAt ?? undefined;
      const rawCommits = await listCommits(client, owner, repoName, since);
      for (const rawCommit of rawCommits) {
        const mapped = mapCommit(rawCommit);
        const authorId = await resolver.resolve(mapped.author);
        await prisma.commit.upsert({
          where: { repoId_sha: { repoId: repoRow.id, sha: mapped.sha } },
          update: {
            authorId,
            authoredAt: mapped.authoredAt,
            committedAt: mapped.committedAt,
            message: mapped.message,
            additions: mapped.additions,
            deletions: mapped.deletions,
          },
          create: {
            sha: mapped.sha,
            repoId: repoRow.id,
            authorId,
            authoredAt: mapped.authoredAt,
            committedAt: mapped.committedAt,
            message: mapped.message,
            additions: mapped.additions,
            deletions: mapped.deletions,
          },
        });
        commitsIngested += 1;
      }

      // ── Pull requests + reviews ────────────────────────────────────────────
      const rawPrs = await listPullRequests(client, owner, repoName);
      for (const rawPr of rawPrs) {
        const mapped = mapPullRequest(rawPr);
        const authorId = await resolver.resolve(mapped.author);
        const prData: Prisma.PullRequestUncheckedCreateInput = {
          githubId: mapped.githubId,
          repoId: repoRow.id,
          number: mapped.number,
          authorId,
          title: mapped.title,
          state: mapped.state,
          createdAt: mapped.createdAt,
          mergedAt: mapped.mergedAt,
          closedAt: mapped.closedAt,
          additions: mapped.additions,
          deletions: mapped.deletions,
          changedFiles: mapped.changedFiles,
        };
        const prRow = await prisma.pullRequest.upsert({
          where: { githubId: mapped.githubId },
          update: prData,
          create: prData,
        });
        prsIngested += 1;

        const rawReviews = await listReviews(client, owner, repoName, mapped.number);
        for (const rawReview of rawReviews) {
          const mappedReview = mapReview(rawReview);
          if (!mappedReview) {
            continue;
          }
          const reviewerId = await resolver.resolve(mappedReview.reviewer);
          await prisma.review.upsert({
            where: { githubId: mappedReview.githubId },
            update: {
              pullRequestId: prRow.id,
              reviewerId,
              state: mappedReview.state,
              submittedAt: mappedReview.submittedAt,
            },
            create: {
              githubId: mappedReview.githubId,
              pullRequestId: prRow.id,
              reviewerId,
              state: mappedReview.state,
              submittedAt: mappedReview.submittedAt,
            },
          });
        }
      }

      // Stamp the repository as synced.
      await prisma.repository.update({
        where: { id: repoRow.id },
        data: { lastSyncedAt: new Date() },
      });
      reposSynced += 1;
    }

    // ── Mark the run successful ───────────────────────────────────────────────
    await prisma.syncRun.update({
      where: { id: syncRun.id },
      data: {
        status: SyncStatus.SUCCESS,
        finishedAt: new Date(),
        reposSynced,
        commitsIngested,
        prsIngested,
      },
    });

    return { syncRunId: syncRun.id, reposSynced, commitsIngested, prsIngested };
  } catch (error) {
    await prisma.syncRun.update({
      where: { id: syncRun.id },
      data: {
        status: SyncStatus.FAILED,
        finishedAt: new Date(),
        reposSynced,
        commitsIngested,
        prsIngested,
        error: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}
