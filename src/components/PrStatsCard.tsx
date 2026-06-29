"use client";

/**
 * src/components/PrStatsCard.tsx
 * SWR fetch of /api/metrics/pull-requests; 4 stat tiles + opened/merged trend.
 */

import useSWR from "swr";
import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { PrTrendChart } from "@/components/charts/PrTrendChart";
import { jsonFetcher } from "@/lib/api/fetcher";
import { toQueryString, type FilterValue } from "@/types/filters";
import type { PrStats } from "@/types/metrics";

export interface PrStatsCardProps {
  filters: FilterValue;
}

function formatHours(value: number | null): string {
  if (value === null) return "—";
  if (value < 24) return `${value.toFixed(1)}h`;
  return `${(value / 24).toFixed(1)}d`;
}

export function PrStatsCard({ filters }: PrStatsCardProps) {
  const key = `/api/metrics/pull-requests?${toQueryString(filters)}`;
  const { data, error, isLoading, mutate } = useSWR<PrStats>(key, jsonFetcher);

  const total = data ? data.totals.open + data.totals.merged + data.totals.closed : 0;

  return (
    <Card title="Pull requests" subtitle="Throughput and review health">
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message="Could not load PR stats." onRetry={() => void mutate()} />
      ) : !data || total === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Open" value={data.totals.open} tone="purple" />
            <StatTile label="Merged" value={data.totals.merged} tone="green" />
            <StatTile label="Closed" value={data.totals.closed} tone="red" />
            <StatTile label="Avg merge" value={formatHours(data.avgTimeToMergeHours)} hint="time to merge" />
          </div>
          <PrTrendChart series={data.series} />
        </>
      )}
    </Card>
  );
}
