/**
 * src/lib/github/fetchers.ts
 *
 * Thin, paginated wrappers over the GitHub REST API. Each fetcher accepts an
 * explicit GitHubClient so callers (and tests) can inject a client or mock.
 *
 * The list endpoints for commits and pull requests omit line-change stats, so
 * those fetchers enrich each item with a per-resource detail call:
 *   - commits  → GET /repos/{owner}/{repo}/commits/{sha}   (adds stats)
 *   - pulls    → GET /repos/{owner}/{repo}/pulls/{number}  (adds additions,
 *                deletions, changed_files)
 *
 * All functions return the raw GitHub payloads typed as the Raw* interfaces
 * from ./mappers; mapping to DTOs happens in the sync layer.
 */

import type { GitHubClient } from "./client";
import type {
  RawOrganization,
  RawRepository,
  RawCommit,
  RawPullRequest,
  RawReview,
} from "./mappers";

/** Fetches a single organisation by its login. */
export async function fetchOrganization(
  client: GitHubClient,
  org: string,
): Promise<RawOrganization> {
  const { data } = await client.rest.orgs.get({ org });
  return data as RawOrganization;
}

/** Lists every repository in the organisation (paginated). */
export async function listRepositories(
  client: GitHubClient,
  org: string,
): Promise<RawRepository[]> {
  const repos = await client.paginate(client.rest.repos.listForOrg, {
    org,
    type: "all",
    per_page: 100,
  });
  return repos as RawRepository[];
}

/**
 * Lists commits on a repository's default branch, optionally only those after
 * `since` (an ISO timestamp) for incremental syncs. Each commit is enriched
 * with line-change stats via a per-commit detail call.
 */
export async function listCommits(
  client: GitHubClient,
  owner: string,
  repo: string,
  since?: Date,
): Promise<RawCommit[]> {
  const summaries = await client.paginate(client.rest.repos.listCommits, {
    owner,
    repo,
    per_page: 100,
    ...(since ? { since: since.toISOString() } : {}),
  });

  // Enrich each commit with stats (the list endpoint omits them).
  const enriched: RawCommit[] = [];
  for (const summary of summaries) {
    const { data } = await client.rest.repos.getCommit({
      owner,
      repo,
      ref: summary.sha,
    });
    enriched.push(data as RawCommit);
  }
  return enriched;
}

/**
 * Lists pull requests on a repository (all states), enriching each with
 * additions / deletions / changed_files via a per-PR detail call.
 */
export async function listPullRequests(
  client: GitHubClient,
  owner: string,
  repo: string,
): Promise<RawPullRequest[]> {
  const summaries = await client.paginate(client.rest.pulls.list, {
    owner,
    repo,
    state: "all",
    per_page: 100,
  });

  const enriched: RawPullRequest[] = [];
  for (const summary of summaries) {
    const { data } = await client.rest.pulls.get({
      owner,
      repo,
      pull_number: summary.number,
    });
    enriched.push(data as RawPullRequest);
  }
  return enriched;
}

/** Lists all review events on a pull request (paginated). */
export async function listReviews(
  client: GitHubClient,
  owner: string,
  repo: string,
  pullNumber: number,
): Promise<RawReview[]> {
  const reviews = await client.paginate(client.rest.pulls.listReviews, {
    owner,
    repo,
    pull_number: pullNumber,
    per_page: 100,
  });
  return reviews as RawReview[];
}
