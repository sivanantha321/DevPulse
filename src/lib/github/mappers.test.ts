/**
 * src/lib/github/mappers.test.ts
 *
 * Unit tests for the pure GitHub → DTO mappers. No network, no database.
 */

import { describe, it, expect } from "vitest";
import { PrState, ReviewState } from "@/generated/prisma/enums";
import {
  mapGitHubUser,
  mapCommitAuthor,
  mapPrState,
  mapReviewState,
  mapOrganization,
  mapRepository,
  mapCommit,
  mapPullRequest,
  mapReview,
  type RawCommit,
  type RawGitHubUser,
  type RawPullRequest,
  type RawRepository,
  type RawReview,
} from "./mappers";

const user: RawGitHubUser = {
  id: 42,
  login: "octocat",
  avatar_url: "https://avatars.githubusercontent.com/u/42",
  name: "The Octocat",
  email: "octocat@github.com",
};

describe("mapGitHubUser", () => {
  it("maps a full user to a contributor descriptor", () => {
    expect(mapGitHubUser(user)).toEqual({
      githubId: 42,
      login: "octocat",
      name: "The Octocat",
      email: "octocat@github.com",
      avatarUrl: "https://avatars.githubusercontent.com/u/42",
    });
  });

  it("returns null for a null user (bot / deleted account)", () => {
    expect(mapGitHubUser(null)).toBeNull();
  });

  it("coerces missing optional fields to null", () => {
    expect(mapGitHubUser({ id: 1, login: "minimal" })).toEqual({
      githubId: 1,
      login: "minimal",
      name: null,
      email: null,
      avatarUrl: null,
    });
  });
});

describe("mapCommitAuthor", () => {
  const baseCommit = (overrides: Partial<RawCommit>): RawCommit => ({
    sha: "abc123",
    commit: {
      message: "test",
      author: { name: "Git Author", email: "git@author.com", date: "2025-01-01T00:00:00Z" },
      committer: { name: "Git Author", email: "git@author.com", date: "2025-01-01T00:00:00Z" },
    },
    author: null,
    ...overrides,
  });

  it("prefers the linked GitHub account when present", () => {
    const result = mapCommitAuthor(baseCommit({ author: user }));
    expect(result?.githubId).toBe(42);
    expect(result?.login).toBe("octocat");
  });

  it("enriches a GitHub account lacking name/email from git metadata", () => {
    const accountWithoutContact: RawGitHubUser = { id: 7, login: "ghost" };
    const result = mapCommitAuthor(baseCommit({ author: accountWithoutContact }));
    expect(result).toEqual({
      githubId: 7,
      login: "ghost",
      name: "Git Author",
      email: "git@author.com",
      avatarUrl: null,
    });
  });

  it("falls back to email-only author when there is no linked account", () => {
    const result = mapCommitAuthor(baseCommit({ author: null }));
    expect(result).toEqual({
      githubId: null,
      login: null,
      name: "Git Author",
      email: "git@author.com",
      avatarUrl: null,
    });
  });

  it("returns null when there is neither an account nor git metadata", () => {
    const result = mapCommitAuthor(
      baseCommit({ author: null, commit: { message: "m", author: null, committer: null } }),
    );
    expect(result).toBeNull();
  });
});

describe("mapPrState", () => {
  it("returns MERGED when merged_at is present (even if state=closed)", () => {
    expect(mapPrState("closed", "2025-01-02T00:00:00Z")).toBe(PrState.MERGED);
  });

  it("returns CLOSED for a closed, unmerged PR", () => {
    expect(mapPrState("closed", null)).toBe(PrState.CLOSED);
  });

  it("returns OPEN for an open PR", () => {
    expect(mapPrState("open", null)).toBe(PrState.OPEN);
    expect(mapPrState("open", undefined)).toBe(PrState.OPEN);
  });

  it("is case-insensitive on the state string", () => {
    expect(mapPrState("CLOSED", null)).toBe(PrState.CLOSED);
  });
});

describe("mapReviewState", () => {
  it("maps each known state", () => {
    expect(mapReviewState("APPROVED")).toBe(ReviewState.APPROVED);
    expect(mapReviewState("CHANGES_REQUESTED")).toBe(ReviewState.CHANGES_REQUESTED);
    expect(mapReviewState("COMMENTED")).toBe(ReviewState.COMMENTED);
    expect(mapReviewState("DISMISSED")).toBe(ReviewState.DISMISSED);
  });

  it("is case-insensitive", () => {
    expect(mapReviewState("approved")).toBe(ReviewState.APPROVED);
  });

  it("returns null for PENDING and unknown states", () => {
    expect(mapReviewState("PENDING")).toBeNull();
    expect(mapReviewState("WHATEVER")).toBeNull();
  });
});

describe("mapOrganization", () => {
  it("maps an organisation payload", () => {
    expect(
      mapOrganization({ id: 100, login: "acme", name: "Acme", avatar_url: "u" }),
    ).toEqual({ githubId: 100, login: "acme", name: "Acme", avatarUrl: "u" });
  });

  it("coerces missing name/avatar to null", () => {
    expect(mapOrganization({ id: 100, login: "acme" })).toEqual({
      githubId: 100,
      login: "acme",
      name: null,
      avatarUrl: null,
    });
  });
});

describe("mapRepository", () => {
  const repo: RawRepository = {
    id: 200,
    name: "alpha",
    full_name: "acme/alpha",
    private: true,
    default_branch: "develop",
    created_at: "2024-01-15T10:00:00Z",
    pushed_at: "2025-06-01T00:00:00Z",
  };

  it("maps a repository and parses dates", () => {
    const result = mapRepository(repo);
    expect(result.githubId).toBe(200);
    expect(result.fullName).toBe("acme/alpha");
    expect(result.defaultBranch).toBe("develop");
    expect(result.isPrivate).toBe(true);
    expect(result.githubCreatedAt).toEqual(new Date("2024-01-15T10:00:00Z"));
    expect(result.pushedAt).toEqual(new Date("2025-06-01T00:00:00Z"));
  });

  it("defaults branch to main and pushedAt to null when absent", () => {
    const result = mapRepository({
      id: 201,
      name: "beta",
      full_name: "acme/beta",
      private: false,
      created_at: "2024-01-15T10:00:00Z",
    });
    expect(result.defaultBranch).toBe("main");
    expect(result.pushedAt).toBeNull();
  });
});

describe("mapCommit", () => {
  it("maps a commit with stats and distinct author/committer dates", () => {
    const commit: RawCommit = {
      sha: "deadbeef",
      commit: {
        message: "feat: thing",
        author: { name: "A", email: "a@x.com", date: "2025-01-01T00:00:00Z" },
        committer: { name: "C", email: "c@x.com", date: "2025-01-02T00:00:00Z" },
      },
      author: user,
      stats: { additions: 10, deletions: 3 },
    };
    const result = mapCommit(commit);
    expect(result.sha).toBe("deadbeef");
    expect(result.message).toBe("feat: thing");
    expect(result.additions).toBe(10);
    expect(result.deletions).toBe(3);
    expect(result.authoredAt).toEqual(new Date("2025-01-01T00:00:00Z"));
    expect(result.committedAt).toEqual(new Date("2025-01-02T00:00:00Z"));
    expect(result.author?.githubId).toBe(42);
  });

  it("defaults additions/deletions to 0 when stats are absent", () => {
    const commit: RawCommit = {
      sha: "nostat",
      commit: {
        message: "chore",
        author: { name: "A", email: "a@x.com", date: "2025-01-01T00:00:00Z" },
        committer: null,
      },
      author: null,
    };
    const result = mapCommit(commit);
    expect(result.additions).toBe(0);
    expect(result.deletions).toBe(0);
    // committedAt falls back to authoredAt when committer date is missing.
    expect(result.committedAt).toEqual(new Date("2025-01-01T00:00:00Z"));
  });
});

describe("mapPullRequest", () => {
  const pr: RawPullRequest = {
    id: 300,
    number: 7,
    title: "Add feature",
    state: "closed",
    user,
    created_at: "2025-01-01T00:00:00Z",
    merged_at: "2025-01-03T00:00:00Z",
    closed_at: "2025-01-03T00:00:00Z",
    additions: 50,
    deletions: 5,
    changed_files: 4,
  };

  it("maps a merged PR with all stats", () => {
    const result = mapPullRequest(pr);
    expect(result.githubId).toBe(300);
    expect(result.number).toBe(7);
    expect(result.state).toBe(PrState.MERGED);
    expect(result.additions).toBe(50);
    expect(result.deletions).toBe(5);
    expect(result.changedFiles).toBe(4);
    expect(result.mergedAt).toEqual(new Date("2025-01-03T00:00:00Z"));
    expect(result.author?.login).toBe("octocat");
  });

  it("handles a null author and missing stats", () => {
    const result = mapPullRequest({
      id: 301,
      number: 8,
      title: "Bot PR",
      state: "open",
      user: null,
      created_at: "2025-01-01T00:00:00Z",
    });
    expect(result.author).toBeNull();
    expect(result.state).toBe(PrState.OPEN);
    expect(result.mergedAt).toBeNull();
    expect(result.closedAt).toBeNull();
    expect(result.additions).toBe(0);
    expect(result.changedFiles).toBe(0);
  });
});

describe("mapReview", () => {
  it("maps a submitted review", () => {
    const review: RawReview = {
      id: 400,
      user,
      state: "APPROVED",
      submitted_at: "2025-01-04T00:00:00Z",
    };
    const result = mapReview(review);
    expect(result).not.toBeNull();
    expect(result?.githubId).toBe(400);
    expect(result?.state).toBe(ReviewState.APPROVED);
    expect(result?.reviewer?.login).toBe("octocat");
    expect(result?.submittedAt).toEqual(new Date("2025-01-04T00:00:00Z"));
  });

  it("returns null for a PENDING review", () => {
    expect(
      mapReview({ id: 401, user, state: "PENDING", submitted_at: null }),
    ).toBeNull();
  });

  it("returns null when submitted_at is missing", () => {
    expect(
      mapReview({ id: 402, user, state: "APPROVED", submitted_at: null }),
    ).toBeNull();
  });
});
