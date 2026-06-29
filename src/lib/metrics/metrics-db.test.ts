/**
 * src/lib/metrics/metrics-db.test.ts
 *
 * Unit coverage for the Prisma-backed metric entry points (getCommitSeries,
 * getPrStats, getTeamActivity) with a mocked prisma client — exercises the
 * query wiring, repoId scoping, and empty paths that the pure-helper tests
 * don't reach.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { commit, pullRequest, review, contributor } = vi.hoisted(() => ({
  commit: { findMany: vi.fn(), groupBy: vi.fn() },
  pullRequest: { findMany: vi.fn(), groupBy: vi.fn() },
  review: { groupBy: vi.fn() },
  contributor: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: { commit, pullRequest, review, contributor } }));

import { getCommitSeries } from "./commits";
import { getPrStats } from "./pull-requests";
import { getTeamActivity } from "./team";

const W = { from: "2025-06-01T00:00:00Z", to: "2025-06-30T00:00:00Z" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getCommitSeries", () => {
  it("buckets rows returned by prisma", async () => {
    commit.findMany.mockResolvedValue([
      { authoredAt: new Date("2025-06-10T00:00:00Z"), additions: 5, deletions: 1 },
    ]);
    const { series } = await getCommitSeries({ ...W });
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ bucket: "2025-06-10", count: 1 });
  });

  it("scopes by repoId when given", async () => {
    commit.findMany.mockResolvedValue([]);
    await getCommitSeries({ ...W, repoId: "r1", granularity: "week" });
    expect(commit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ repoId: "r1" }) }),
    );
  });
});

describe("getPrStats", () => {
  it("maps rows and first review for latency", async () => {
    pullRequest.findMany.mockResolvedValue([
      {
        state: "MERGED", createdAt: new Date("2025-06-01T00:00:00Z"),
        mergedAt: new Date("2025-06-02T00:00:00Z"), additions: 10, deletions: 0,
        reviews: [{ submittedAt: new Date("2025-06-01T02:00:00Z") }],
      },
    ]);
    const stats = await getPrStats({ ...W });
    expect(stats.totals.merged).toBe(1);
    expect(stats.avgReviewLatencyHours).toBe(2);
  });

  it("handles PRs with no reviews (null firstReviewAt)", async () => {
    pullRequest.findMany.mockResolvedValue([
      { state: "OPEN", createdAt: new Date("2025-06-01T00:00:00Z"), mergedAt: null, additions: 1, deletions: 0, reviews: [] },
    ]);
    const stats = await getPrStats({ ...W, repoId: "r1" });
    expect(stats.avgReviewLatencyHours).toBeNull();
  });
});

describe("getTeamActivity", () => {
  it("returns empty when no tallies", async () => {
    commit.groupBy.mockResolvedValue([]);
    pullRequest.groupBy.mockResolvedValue([]);
    review.groupBy.mockResolvedValue([]);
    expect(await getTeamActivity({ ...W })).toEqual({ contributors: [] });
    expect(contributor.findMany).not.toHaveBeenCalled();
  });

  it("merges grouped counts into contributors and applies repoId", async () => {
    commit.groupBy.mockResolvedValue([{ authorId: "a", _count: { _all: 3 } }]);
    pullRequest.groupBy.mockResolvedValue([{ authorId: "a", _count: { _all: 1 } }]);
    review.groupBy.mockResolvedValue([{ reviewerId: "a", _count: { _all: 2 } }]);
    contributor.findMany.mockResolvedValue([{ id: "a", login: "alice", avatarUrl: null }]);
    const { contributors } = await getTeamActivity({ ...W, repoId: "r1" });
    expect(contributors[0]).toMatchObject({ id: "a", commits: 3, reviews: 2 });
    // repoId routed into the review relation filter
    expect(review.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ pullRequest: { repoId: "r1" } }) }),
    );
  });
});
