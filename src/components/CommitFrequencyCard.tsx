"use client";

/**
 * src/components/CommitFrequencyCard.tsx
 * SWR fetch of /api/metrics/commits keyed on filters; chart + loading/empty/error.
 */

import useSWR from "swr";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { CommitFrequencyChart } from "@/components/charts/CommitFrequencyChart";
import { jsonFetcher } from "@/lib/api/fetcher";
import { toQueryString, type FilterValue } from "@/types/filters";
import type { CommitSeries } from "@/types/metrics";

export interface CommitFrequencyCardProps {
  filters: FilterValue;
}

export function CommitFrequencyCard({ filters }: CommitFrequencyCardProps) {
  const key = `/api/metrics/commits?${toQueryString(filters)}`;
  const { data, error, isLoading, mutate } = useSWR<CommitSeries>(key, jsonFetcher);

  return (
    <Card title="Commit frequency" subtitle="Commits and lines added per bucket">
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message="Could not load commits." onRetry={() => void mutate()} />
      ) : !data || data.series.length === 0 ? (
        <EmptyState />
      ) : (
        <CommitFrequencyChart series={data.series} />
      )}
    </Card>
  );
}
