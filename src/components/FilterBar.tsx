"use client";

/**
 * src/components/FilterBar.tsx
 *
 * Date-range + repository filters. Selections are written to URL search params
 * (?from&to&repoId&granularity) so the dashboard state is shareable and the
 * server can read it. Cards re-fetch when the params change.
 */

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type { RepositoryListItem } from "@/app/api/repositories/route";
import type { FilterValue } from "@/types/filters";

export interface FilterBarProps {
  repos: RepositoryListItem[];
  value: FilterValue;
}

/** ISO timestamp → yyyy-mm-dd for <input type=date>. */
function toDateInput(iso: string): string {
  return iso.slice(0, 10);
}

export function FilterBar({ repos, value }: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function update(patch: Partial<FilterValue>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
        From
        <input
          type="date"
          value={toDateInput(value.from)}
          onChange={(e) => update({ from: new Date(e.target.value).toISOString() })}
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
        To
        <input
          type="date"
          value={toDateInput(value.to)}
          onChange={(e) => update({ to: new Date(e.target.value).toISOString() })}
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
        Repository
        <select
          value={value.repoId ?? ""}
          onChange={(e) => update({ repoId: e.target.value || undefined })}
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        >
          <option value="">All repos</option>
          {repos.map((r) => (
            <option key={r.id} value={r.id}>{r.fullName}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
        Bucket
        <select
          value={value.granularity ?? "day"}
          onChange={(e) => update({ granularity: e.target.value as "day" | "week" })}
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        >
          <option value="day">Daily</option>
          <option value="week">Weekly</option>
        </select>
      </label>
    </div>
  );
}
