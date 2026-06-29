"use client";

/**
 * src/components/TeamActivityCard.tsx — SWR fetch of /api/metrics/team.
 */

import useSWR from "swr";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TeamActivityTable } from "@/components/TeamActivityTable";
import { jsonFetcher } from "@/lib/api/fetcher";
import { toQueryString, type FilterValue } from "@/types/filters";
import type { TeamActivity } from "@/types/metrics";

export interface TeamActivityCardProps {
  filters: FilterValue;
}

export function TeamActivityCard({ filters }: TeamActivityCardProps) {
  const key = `/api/metrics/team?${toQueryString(filters)}`;
  const { data, error, isLoading, mutate } = useSWR<TeamActivity>(key, jsonFetcher);

  return (
    <Card title="Team activity" subtitle="Per-contributor rollup">
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message="Could not load team activity." onRetry={() => void mutate()} />
      ) : !data || data.contributors.length === 0 ? (
        <EmptyState />
      ) : (
        <TeamActivityTable contributors={data.contributors} />
      )}
    </Card>
  );
}
