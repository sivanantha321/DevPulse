/**
 * src/lib/metrics/team.ts
 *
 * Team-activity metric: a per-contributor rollup of commits authored, PRs
 * opened, PRs merged, and reviews submitted within a window.
 *
 * Rows represent GitHub identities (Contributor), not app users — contributors
 * who never logged in still appear. The merge logic (mergeTeamActivity) is a
 * pure function over per-metric tallies, separated from the Prisma queries.
 */

import { prisma } from "@/lib/db";
import { PrState } from "@/generated/prisma/enums";
import type { MetricsParams, TeamActivity, TeamContributor } from "@/types/metrics";

/** Per-contributor tallies keyed by contributor id (any subset may be present). */
export interface ContributorTallies {
  commits: Map<string, number>;
  prsOpened: Map<string, number>;
  prsMerged: Map<string, number>;
  reviews: Map<string, number>;
}

/** Identity fields for a contributor, used to shape the output rows. */
export interface ContributorIdentity {
  id: string;
  login: string | null;
  avatarUrl: string | null;
}

/**
 * Merges per-metric tallies into sorted contributor rows. Pure: no I/O.
 * Contributors are included when they appear in `identities`; tallies missing
 * an id contribute zero. Rows are sorted by total activity (desc), then id
 * (asc) for stable ordering.
 */
export function mergeTeamActivity(
  identities: ContributorIdentity[],
  tallies: ContributorTallies,
): TeamContributor[] {
  const rows: TeamContributor[] = identities.map((identity) => ({
    id: identity.id,
    login: identity.login,
    avatarUrl: identity.avatarUrl,
    commits: tallies.commits.get(identity.id) ?? 0,
    prsOpened: tallies.prsOpened.get(identity.id) ?? 0,
    prsMerged: tallies.prsMerged.get(identity.id) ?? 0,
    reviews: tallies.reviews.get(identity.id) ?? 0,
  }));

  const total = (r: TeamContributor): number =>
    r.commits + r.prsOpened + r.prsMerged + r.reviews;

  return rows.sort((a, b) => total(b) - total(a) || a.id.localeCompare(b.id));
}

/** Converts a Prisma groupBy result into a Map of id → count. */
function toCountMap<K extends string>(
  groups: Array<Record<K, string | null> & { _count: { _all: number } }>,
  key: K,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const group of groups) {
    const id = group[key];
    if (id !== null) {
      map.set(id, group._count._all);
    }
  }
  return map;
}

/**
 * Returns per-contributor activity for a window, optionally scoped to a single
 * repository. Only contributors with at least one tracked action in the window
 * are returned.
 */
export async function getTeamActivity(params: MetricsParams): Promise<TeamActivity> {
  const from = new Date(params.from);
  const to = new Date(params.to);
  const repoFilter = params.repoId ? { repoId: params.repoId } : {};

  const [commitGroups, prOpenedGroups, prMergedGroups, reviewGroups] = await Promise.all([
    prisma.commit.groupBy({
      by: ["authorId"],
      where: { authoredAt: { gte: from, lte: to }, authorId: { not: null }, ...repoFilter },
      _count: { _all: true },
    }),
    prisma.pullRequest.groupBy({
      by: ["authorId"],
      where: { createdAt: { gte: from, lte: to }, authorId: { not: null }, ...repoFilter },
      _count: { _all: true },
    }),
    prisma.pullRequest.groupBy({
      by: ["authorId"],
      where: {
        createdAt: { gte: from, lte: to },
        state: PrState.MERGED,
        authorId: { not: null },
        ...repoFilter,
      },
      _count: { _all: true },
    }),
    prisma.review.groupBy({
      by: ["reviewerId"],
      where: {
        submittedAt: { gte: from, lte: to },
        reviewerId: { not: null },
        ...(params.repoId ? { pullRequest: { repoId: params.repoId } } : {}),
      },
      _count: { _all: true },
    }),
  ]);

  const tallies: ContributorTallies = {
    commits: toCountMap(commitGroups, "authorId"),
    prsOpened: toCountMap(prOpenedGroups, "authorId"),
    prsMerged: toCountMap(prMergedGroups, "authorId"),
    reviews: toCountMap(reviewGroups, "reviewerId"),
  };

  // Collect every contributor id that appears in any tally.
  const ids = new Set<string>([
    ...tallies.commits.keys(),
    ...tallies.prsOpened.keys(),
    ...tallies.prsMerged.keys(),
    ...tallies.reviews.keys(),
  ]);

  if (ids.size === 0) {
    return { contributors: [] };
  }

  const contributors = await prisma.contributor.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, login: true, avatarUrl: true },
  });

  return { contributors: mergeTeamActivity(contributors, tallies) };
}
