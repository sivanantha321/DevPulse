/**
 * src/lib/metrics/team.test.ts
 *
 * Unit tests for the pure team-activity merge helper. No database access.
 */

import { describe, it, expect } from "vitest";
import {
  mergeTeamActivity,
  type ContributorIdentity,
  type ContributorTallies,
} from "./team";

const identities: ContributorIdentity[] = [
  { id: "alice", login: "alice", avatarUrl: "a.png" },
  { id: "bob", login: "bob", avatarUrl: null },
  { id: "carol", login: null, avatarUrl: null },
];

const tallies = (overrides: Partial<ContributorTallies> = {}): ContributorTallies => ({
  commits: new Map(),
  prsOpened: new Map(),
  prsMerged: new Map(),
  reviews: new Map(),
  ...overrides,
});

describe("mergeTeamActivity", () => {
  it("returns an empty list when there are no identities", () => {
    expect(mergeTeamActivity([], tallies())).toEqual([]);
  });

  it("zero-fills metrics absent from the tallies", () => {
    const result = mergeTeamActivity(
      [{ id: "alice", login: "alice", avatarUrl: "a.png" }],
      tallies({ commits: new Map([["alice", 3]]) }),
    );
    expect(result).toEqual([
      { id: "alice", login: "alice", avatarUrl: "a.png", commits: 3, prsOpened: 0, prsMerged: 0, reviews: 0 },
    ]);
  });

  it("merges all four metrics per contributor", () => {
    const result = mergeTeamActivity(
      identities,
      tallies({
        commits: new Map([["alice", 10], ["bob", 5]]),
        prsOpened: new Map([["alice", 2], ["bob", 3]]),
        prsMerged: new Map([["alice", 2], ["bob", 1]]),
        reviews: new Map([["carol", 4]]),
      }),
    );
    const alice = result.find((r) => r.id === "alice");
    expect(alice).toEqual({
      id: "alice",
      login: "alice",
      avatarUrl: "a.png",
      commits: 10,
      prsOpened: 2,
      prsMerged: 2,
      reviews: 0, // reviews belong to carol, not alice
    });
    const carol = result.find((r) => r.id === "carol");
    expect(carol?.reviews).toBe(4);
  });

  it("sorts by total activity descending, then id ascending", () => {
    const result = mergeTeamActivity(
      identities,
      tallies({
        commits: new Map([["alice", 1], ["bob", 10], ["carol", 1]]),
      }),
    );
    // bob (10) first; alice and carol tie at 1 → id ascending (alice before carol).
    expect(result.map((r) => r.id)).toEqual(["bob", "alice", "carol"]);
  });

  it("preserves null login and avatarUrl for email-only contributors", () => {
    const result = mergeTeamActivity(
      [{ id: "carol", login: null, avatarUrl: null }],
      tallies({ reviews: new Map([["carol", 1]]) }),
    );
    expect(result[0]).toMatchObject({ id: "carol", login: null, avatarUrl: null, reviews: 1 });
  });
});
