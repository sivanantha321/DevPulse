/**
 * src/lib/github/sync.test.ts
 *
 * Unit coverage for the sync orchestrator + ContributorResolver with mocked
 * fetchers and prisma. No network, no DB. Verifies upsert wiring, the
 * SyncRun lifecycle, contributor resolution branches, and the failure path.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { syncRun, organization, repository, contributor, commit, pullRequest, review } = vi.hoisted(() => ({
  syncRun: { create: vi.fn(), update: vi.fn() },
  organization: { upsert: vi.fn() },
  repository: { upsert: vi.fn(), update: vi.fn() },
  contributor: { upsert: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  commit: { upsert: vi.fn() },
  pullRequest: { upsert: vi.fn() },
  review: { upsert: vi.fn() },
}));
vi.mock("@/lib/db", () => ({
  prisma: { syncRun, organization, repository, contributor, commit, pullRequest, review },
}));

const { fetchOrganization, listRepositories, listCommits, listPullRequests, listReviews } = vi.hoisted(() => ({
  fetchOrganization: vi.fn(),
  listRepositories: vi.fn(),
  listCommits: vi.fn(),
  listPullRequests: vi.fn(),
  listReviews: vi.fn(),
}));
vi.mock("./fetchers", () => ({
  fetchOrganization,
  listRepositories,
  listCommits,
  listPullRequests,
  listReviews,
}));
vi.mock("./client", () => ({ getGitHubClient: () => ({}) }));

import { runSync } from "./sync";

const fakeClient = {} as never;

beforeEach(() => {
  vi.clearAllMocks();
  syncRun.create.mockResolvedValue({ id: "run1" });
  syncRun.update.mockResolvedValue({});
  organization.upsert.mockResolvedValue({ id: "org1" });
  repository.upsert.mockResolvedValue({ id: "repo1", lastSyncedAt: null });
  repository.update.mockResolvedValue({});
  contributor.upsert.mockResolvedValue({ id: "c1" });
  contributor.findFirst.mockResolvedValue(null);
  contributor.create.mockResolvedValue({ id: "c-email" });
  commit.upsert.mockResolvedValue({});
  pullRequest.upsert.mockResolvedValue({ id: "pr1" });
  review.upsert.mockResolvedValue({});
});

const ORG = { id: 1, login: "acme", name: "Acme", avatar_url: null };
const REPO = { id: 2, name: "alpha", full_name: "acme/alpha", private: false, created_at: "2025-01-01T00:00:00Z" };

describe("runSync", () => {
  it("ingests org→repo→commit→PR→review and marks SUCCESS", async () => {
    fetchOrganization.mockResolvedValue(ORG);
    listRepositories.mockResolvedValue([REPO]);
    listCommits.mockResolvedValue([
      { sha: "s1", commit: { message: "m", author: { name: "A", email: "a@x.com", date: "2025-06-01T00:00:00Z" }, committer: null }, author: { id: 9, login: "alice" }, stats: { additions: 3, deletions: 1 } },
    ]);
    listPullRequests.mockResolvedValue([
      { id: 100, number: 1, title: "PR", state: "open", user: { id: 9, login: "alice" }, created_at: "2025-06-01T00:00:00Z" },
    ]);
    listReviews.mockResolvedValue([
      { id: 200, user: { id: 9, login: "alice" }, state: "APPROVED", submitted_at: "2025-06-01T01:00:00Z" },
    ]);

    const res = await runSync({ org: "acme", client: fakeClient });
    expect(res).toMatchObject({ reposSynced: 1, commitsIngested: 1, prsIngested: 1 });
    expect(commit.upsert).toHaveBeenCalledOnce();
    expect(review.upsert).toHaveBeenCalledOnce();
    expect(syncRun.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "SUCCESS" }) }),
    );
  });

  it("resolves an email-only commit author via create", async () => {
    fetchOrganization.mockResolvedValue(ORG);
    listRepositories.mockResolvedValue([REPO]);
    listCommits.mockResolvedValue([
      { sha: "s1", commit: { message: "m", author: { name: "Ext", email: "ext@x.com", date: "2025-06-01T00:00:00Z" }, committer: null }, author: null },
    ]);
    listPullRequests.mockResolvedValue([]);
    await runSync({ org: "acme", client: fakeClient });
    expect(contributor.create).toHaveBeenCalledOnce();
    expect(contributor.upsert).not.toHaveBeenCalled();
  });

  it("filters to repoFullNames", async () => {
    fetchOrganization.mockResolvedValue(ORG);
    listRepositories.mockResolvedValue([REPO, { ...REPO, id: 3, full_name: "acme/beta" }]);
    listCommits.mockResolvedValue([]);
    listPullRequests.mockResolvedValue([]);
    const res = await runSync({ org: "acme", client: fakeClient, repoFullNames: ["acme/alpha"] });
    expect(res.reposSynced).toBe(1);
  });

  it("marks FAILED and rethrows on fetch error", async () => {
    fetchOrganization.mockRejectedValue(new Error("boom"));
    await expect(runSync({ org: "acme", client: fakeClient })).rejects.toThrow("boom");
    expect(syncRun.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "FAILED", error: "boom" }) }),
    );
  });

  it("throws when no org is configured", async () => {
    const prev = process.env["GITHUB_ORG"];
    delete process.env["GITHUB_ORG"];
    await expect(runSync({ client: fakeClient })).rejects.toThrow(/GITHUB_ORG/);
    if (prev) process.env["GITHUB_ORG"] = prev;
  });
});
