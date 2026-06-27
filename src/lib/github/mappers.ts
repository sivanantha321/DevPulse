/**
 * src/lib/github/mappers.ts
 *
 * Pure functions that map raw GitHub REST API payloads (snake_case) into
 * normalised DTOs (camelCase) ready for persistence.
 *
 * These functions perform NO I/O and NO database access — they are the
 * highest-value unit-test target. Foreign keys that require a database lookup
 * (repoId, authorId, reviewerId, pullRequestId) are intentionally NOT set
 * here; the sync orchestrator resolves them.
 *
 * Edge cases handled:
 *   - Bot / null GitHub users (author === null on a commit or PR).
 *   - Email-only commit authors (git metadata present, no linked account).
 *   - PR state derivation (open/closed + merged_at → OPEN | CLOSED | MERGED).
 *   - Review state mapping; PENDING reviews are skipped (not yet submitted).
 */

import { PrState, ReviewState } from "@/generated/prisma/enums";

// ===========================================================================
// Raw GitHub payload shapes (minimal subsets of the REST API responses)
// ===========================================================================

/** A GitHub user/account as embedded in API responses. */
export interface RawGitHubUser {
  id: number;
  login: string;
  avatar_url?: string | null;
  name?: string | null;
  email?: string | null;
}

/** Raw organisation payload (GET /orgs/{org}). */
export interface RawOrganization {
  id: number;
  login: string;
  name?: string | null;
  avatar_url?: string | null;
}

/** Raw repository payload (GET /orgs/{org}/repos). */
export interface RawRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch?: string | null;
  created_at: string;
  pushed_at?: string | null;
}

/** Git-level author/committer metadata embedded in a commit. */
export interface RawCommitAuthor {
  name?: string | null;
  email?: string | null;
  date?: string | null;
}

/** Raw commit payload (GET /repos/{owner}/{repo}/commits). */
export interface RawCommit {
  sha: string;
  commit: {
    message: string;
    author: RawCommitAuthor | null;
    committer: RawCommitAuthor | null;
  };
  author: RawGitHubUser | null;
  stats?: { additions?: number; deletions?: number } | null;
}

/** Raw pull request payload (GET /repos/{owner}/{repo}/pulls). */
export interface RawPullRequest {
  id: number;
  number: number;
  title: string;
  state: string;
  user: RawGitHubUser | null;
  created_at: string;
  merged_at?: string | null;
  closed_at?: string | null;
  additions?: number;
  deletions?: number;
  changed_files?: number;
}

/** Raw review payload (GET /repos/{owner}/{repo}/pulls/{number}/reviews). */
export interface RawReview {
  id: number;
  user: RawGitHubUser | null;
  state: string;
  submitted_at?: string | null;
}

// ===========================================================================
// Mapped DTOs (camelCase; foreign keys resolved later by the sync layer)
// ===========================================================================

/**
 * A normalised contributor descriptor. `githubId` is null for email-only
 * commit authors with no linked GitHub account. The sync layer resolves this
 * descriptor to a Contributor row.
 */
export interface MappedContributor {
  githubId: number | null;
  login: string | null;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}

export interface MappedOrganization {
  githubId: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface MappedRepository {
  githubId: number;
  name: string;
  fullName: string;
  defaultBranch: string;
  isPrivate: boolean;
  githubCreatedAt: Date;
  pushedAt: Date | null;
}

export interface MappedCommit {
  sha: string;
  author: MappedContributor | null;
  authoredAt: Date;
  committedAt: Date;
  message: string;
  additions: number;
  deletions: number;
}

export interface MappedPullRequest {
  githubId: number;
  number: number;
  title: string;
  state: PrState;
  author: MappedContributor | null;
  createdAt: Date;
  mergedAt: Date | null;
  closedAt: Date | null;
  additions: number;
  deletions: number;
  changedFiles: number;
}

export interface MappedReview {
  githubId: number;
  reviewer: MappedContributor | null;
  state: ReviewState;
  submittedAt: Date;
}

// ===========================================================================
// Helpers
// ===========================================================================

/** Maps a GitHub account object to a contributor descriptor, or null. */
export function mapGitHubUser(user: RawGitHubUser | null): MappedContributor | null {
  if (!user) {
    return null;
  }
  return {
    githubId: user.id,
    login: user.login,
    name: user.name ?? null,
    email: user.email ?? null,
    avatarUrl: user.avatar_url ?? null,
  };
}

/**
 * Resolves the author of a commit. Prefers the linked GitHub account; falls
 * back to git-level author metadata (name + email) for email-only authors.
 * Returns null when neither is usable.
 */
export function mapCommitAuthor(commit: RawCommit): MappedContributor | null {
  const githubUser = mapGitHubUser(commit.author);
  if (githubUser) {
    // Enrich with git-level name/email when the account lacks them.
    return {
      ...githubUser,
      name: githubUser.name ?? commit.commit.author?.name ?? null,
      email: githubUser.email ?? commit.commit.author?.email ?? null,
    };
  }

  // No linked account — use git metadata if an email is present.
  const gitAuthor = commit.commit.author;
  if (gitAuthor && (gitAuthor.email || gitAuthor.name)) {
    return {
      githubId: null,
      login: null,
      name: gitAuthor.name ?? null,
      email: gitAuthor.email ?? null,
      avatarUrl: null,
    };
  }

  return null;
}

/** Derives the DevPulse PR state from GitHub's state + merged_at. */
export function mapPrState(state: string, mergedAt: string | null | undefined): PrState {
  if (mergedAt) {
    return PrState.MERGED;
  }
  return state.toLowerCase() === "closed" ? PrState.CLOSED : PrState.OPEN;
}

/**
 * Maps a GitHub review state to a DevPulse ReviewState.
 * Returns null for PENDING (not yet submitted) or any unrecognised state,
 * signalling the caller to skip the review.
 */
export function mapReviewState(state: string): ReviewState | null {
  switch (state.toUpperCase()) {
    case "APPROVED":
      return ReviewState.APPROVED;
    case "CHANGES_REQUESTED":
      return ReviewState.CHANGES_REQUESTED;
    case "COMMENTED":
      return ReviewState.COMMENTED;
    case "DISMISSED":
      return ReviewState.DISMISSED;
    default:
      // PENDING or unknown — skip.
      return null;
  }
}

// ===========================================================================
// Top-level mappers
// ===========================================================================

export function mapOrganization(org: RawOrganization): MappedOrganization {
  return {
    githubId: org.id,
    login: org.login,
    name: org.name ?? null,
    avatarUrl: org.avatar_url ?? null,
  };
}

export function mapRepository(repo: RawRepository): MappedRepository {
  return {
    githubId: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    defaultBranch: repo.default_branch ?? "main",
    isPrivate: repo.private,
    githubCreatedAt: new Date(repo.created_at),
    pushedAt: repo.pushed_at ? new Date(repo.pushed_at) : null,
  };
}

export function mapCommit(commit: RawCommit): MappedCommit {
  // authoredAt comes from git author date; committedAt from committer date.
  // Fall back to author date if committer metadata is missing.
  const authoredDate = commit.commit.author?.date;
  const committedDate = commit.commit.committer?.date ?? authoredDate;

  return {
    sha: commit.sha,
    author: mapCommitAuthor(commit),
    authoredAt: authoredDate ? new Date(authoredDate) : new Date(0),
    committedAt: committedDate ? new Date(committedDate) : new Date(0),
    message: commit.commit.message,
    additions: commit.stats?.additions ?? 0,
    deletions: commit.stats?.deletions ?? 0,
  };
}

export function mapPullRequest(pr: RawPullRequest): MappedPullRequest {
  return {
    githubId: pr.id,
    number: pr.number,
    title: pr.title,
    state: mapPrState(pr.state, pr.merged_at),
    author: mapGitHubUser(pr.user),
    createdAt: new Date(pr.created_at),
    mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
    closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
    additions: pr.additions ?? 0,
    deletions: pr.deletions ?? 0,
    changedFiles: pr.changed_files ?? 0,
  };
}

/**
 * Maps a review payload. Returns null when the review should be skipped
 * (PENDING/unknown state, or no submitted_at timestamp).
 */
export function mapReview(review: RawReview): MappedReview | null {
  const state = mapReviewState(review.state);
  if (!state || !review.submitted_at) {
    return null;
  }
  return {
    githubId: review.id,
    reviewer: mapGitHubUser(review.user),
    state,
    submittedAt: new Date(review.submitted_at),
  };
}
