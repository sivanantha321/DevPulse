"use client";

/**
 * src/components/SyncButton.tsx
 *
 * Triggers POST /api/sync (ADMIN only) and polls GET /api/sync/status every 2s
 * while a run is RUNNING, rendering the latest status via SyncStatusBadge.
 */

import { useState } from "react";
import useSWR from "swr";
import { jsonFetcher } from "@/lib/api/fetcher";
import { SyncStatusBadge } from "./SyncStatusBadge";

interface SyncStatus {
  latest: { status: string; finishedAt: string | null } | null;
}

export interface SyncButtonProps {
  isAdmin: boolean;
}

export function SyncButton({ isAdmin }: SyncButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const { data, mutate } = useSWR<SyncStatus>("/api/sync/status", jsonFetcher, {
    refreshInterval: (latest) => (latest?.latest?.status === "RUNNING" ? 2000 : 0),
  });

  const running = data?.latest?.status === "RUNNING";

  async function triggerSync() {
    setError(null);
    const res = await fetch("/api/sync", { method: "POST" });
    if (!res.ok) {
      setError(res.status === 429 ? "A sync is already running." : "Failed to start sync.");
      return;
    }
    void mutate();
  }

  return (
    <div className="flex items-center gap-3">
      <SyncStatusBadge
        status={data?.latest?.status ?? null}
        finishedAt={data?.latest?.finishedAt ?? null}
      />
      {isAdmin ? (
        <button
          type="button"
          onClick={triggerSync}
          disabled={running}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {running ? "Syncing…" : "Sync now"}
        </button>
      ) : null}
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </div>
  );
}
