/**
 * src/lib/github/fetchers.test.ts
 *
 * Unit tests for the paginated fetchers. The GitHubClient is mocked so no
 * network access occurs — these verify pagination wiring and the per-resource
 * enrichment calls for commits and pull requests.
 */

import { describe, it, expect, vi } from "vitest";
import {
  listRepositories,
  listCommits,
  listPullRequests,
  listReviews,
  fetchOrganization,
} from "./fetchers";
import type { GitHubClient } from "./client";

describe("fetchOrganization", () => {
  it("returns the org payload from orgs.get", async () => {
    const get = vi.fn().mockResolvedValue({ data: { id: 1, login: "acme" } });
    const client = { rest: { orgs: { get } } } as unknown as GitHubClient;

    const org = await fetchOrganization(client, "acme");
    expect(org.login).toBe("acme");
    expect(get).toHaveBeenCalledWith({ org: "acme" });
  });
});

describe("listRepositories", () => {
  it("paginates repos.listForOrg with type=all", async () => {
    const paginate = vi.fn().mockResolvedValue([
      {
        id: 1,
        name: "alpha",
        full_name: "acme/alpha",
        private: false,
        created_at: "2024-01-01T00:00:00Z",
      },
    ]);
    const client = {
      paginate,
      rest: { repos: { listForOrg: "LIST_FOR_ORG" } },
    } as unknown as GitHubClient;

    const repos = await listRepositories(client, "acme");
    expect(repos).toHaveLength(1);
    expect(paginate).toHaveBeenCalledWith("LIST_FOR_ORG", {
      org: "acme",
      type: "all",
      per_page: 100,
    });
  });
});

describe("listCommits", () => {
  it("enriches each summary with a getCommit detail call", async () => {
    const paginate = vi.fn().mockResolvedValue([{ sha: "s1" }, { sha: "s2" }]);
    const getCommit = vi.fn().mockImplementation(({ ref }: { ref: string }) =>
      Promise.resolve({
        data: {
          sha: ref,
          commit: { message: "m", author: null, committer: null },
          author: null,
        },
      }),
    );
    const client = {
      paginate,
      rest: { repos: { listCommits: "LIST_COMMITS", getCommit } },
    } as unknown as GitHubClient;

    const commits = await listCommits(client, "acme", "alpha");
    expect(commits.map((c) => c.sha)).toEqual(["s1", "s2"]);
    expect(getCommit).toHaveBeenCalledTimes(2);
  });

  it("passes `since` to the list call when provided", async () => {
    const paginate = vi.fn().mockResolvedValue([]);
    const client = {
      paginate,
      rest: { repos: { listCommits: "LC", getCommit: vi.fn() } },
    } as unknown as GitHubClient;

    const since = new Date("2025-01-01T00:00:00Z");
    await listCommits(client, "acme", "alpha", since);
    expect(paginate).toHaveBeenCalledWith("LC", {
      owner: "acme",
      repo: "alpha",
      per_page: 100,
      since: since.toISOString(),
    });
  });

  it("omits `since` when not provided", async () => {
    const paginate = vi.fn().mockResolvedValue([]);
    const client = {
      paginate,
      rest: { repos: { listCommits: "LC", getCommit: vi.fn() } },
    } as unknown as GitHubClient;

    await listCommits(client, "acme", "alpha");
    expect(paginate).toHaveBeenCalledWith("LC", {
      owner: "acme",
      repo: "alpha",
      per_page: 100,
    });
  });
});

describe("listPullRequests", () => {
  it("enriches each summary with a pulls.get detail call", async () => {
    const paginate = vi.fn().mockResolvedValue([{ number: 1 }, { number: 2 }]);
    const get = vi.fn().mockImplementation(({ pull_number }: { pull_number: number }) =>
      Promise.resolve({
        data: {
          id: pull_number * 10,
          number: pull_number,
          title: `PR ${pull_number}`,
          state: "open",
          user: null,
          created_at: "2025-01-01T00:00:00Z",
        },
      }),
    );
    const client = {
      paginate,
      rest: { pulls: { list: "PULLS_LIST", get } },
    } as unknown as GitHubClient;

    const prs = await listPullRequests(client, "acme", "alpha");
    expect(prs.map((p) => p.number)).toEqual([1, 2]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(paginate).toHaveBeenCalledWith("PULLS_LIST", {
      owner: "acme",
      repo: "alpha",
      state: "all",
      per_page: 100,
    });
  });
});

describe("listReviews", () => {
  it("paginates pulls.listReviews for a PR number", async () => {
    const paginate = vi.fn().mockResolvedValue([
      { id: 1, user: null, state: "APPROVED", submitted_at: "2025-01-01T00:00:00Z" },
    ]);
    const client = {
      paginate,
      rest: { pulls: { listReviews: "LIST_REVIEWS" } },
    } as unknown as GitHubClient;

    const reviews = await listReviews(client, "acme", "alpha", 7);
    expect(reviews).toHaveLength(1);
    expect(paginate).toHaveBeenCalledWith("LIST_REVIEWS", {
      owner: "acme",
      repo: "alpha",
      pull_number: 7,
      per_page: 100,
    });
  });
});
