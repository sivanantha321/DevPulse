/**
 * src/app/(dashboard)/page.tsx — dashboard root (Server Component).
 * Reads filters from searchParams (default: last 30 days), loads the repo list
 * server-side, and renders the header, filter bar, and metric cards.
 */

import { prisma } from "@/lib/db";
import { auth } from "@/auth";
import { DashboardHeader } from "@/components/DashboardHeader";
import { FilterBar } from "@/components/FilterBar";
import { CommitFrequencyCard } from "@/components/CommitFrequencyCard";
import { PrStatsCard } from "@/components/PrStatsCard";
import { TeamActivityCard } from "@/components/TeamActivityCard";
import type { FilterValue } from "@/types/filters";

const DAY_MS = 86_400_000;

function defaults(): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * DAY_MS);
  return { from: from.toISOString(), to: to.toISOString() };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const session = await auth();
  const d = defaults();
  const filters: FilterValue = {
    from: sp.from ?? d.from,
    to: sp.to ?? d.to,
    repoId: sp.repoId,
    granularity: sp.granularity === "week" ? "week" : "day",
  };

  const repos = await prisma.repository.findMany({
    select: { id: true, fullName: true, isPrivate: true, lastSyncedAt: true },
    orderBy: { fullName: "asc" },
  });
  const repoList = repos.map((r) => ({
    id: r.id,
    fullName: r.fullName,
    isPrivate: r.isPrivate,
    lastSyncedAt: r.lastSyncedAt ? r.lastSyncedAt.toISOString() : null,
  }));

  return (
    <>
      <DashboardHeader isAdmin={session?.user?.role === "ADMIN"} />
      <FilterBar repos={repoList} value={filters} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <CommitFrequencyCard filters={filters} />
        </div>
        <PrStatsCard filters={filters} />
        <TeamActivityCard filters={filters} />
      </div>
    </>
  );
}
