"use client";

/**
 * src/components/SyncStatusBadge.tsx — last-sync status pill.
 */

export interface SyncStatusBadgeProps {
  status: string | null;
  finishedAt: string | null;
}

const STYLES: Record<string, string> = {
  RUNNING: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  SUCCESS: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  FAILED: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

export function SyncStatusBadge({ status, finishedAt }: SyncStatusBadgeProps) {
  if (!status) {
    return <span className="text-xs text-gray-400">Never synced</span>;
  }
  const style = STYLES[status] ?? "bg-gray-100 text-gray-600";
  const when = finishedAt ? new Date(finishedAt).toLocaleString() : null;
  return (
    <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
      <span className={`rounded-full px-2 py-0.5 font-medium ${style}`}>{status}</span>
      {when ? <span>Last synced {when}</span> : null}
    </span>
  );
}
