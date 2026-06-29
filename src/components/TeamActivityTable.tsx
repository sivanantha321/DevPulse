"use client";

/**
 * src/components/TeamActivityTable.tsx — sortable per-contributor table.
 */

import { useState } from "react";
import type { TeamContributor } from "@/types/metrics";

export type SortKey = "commits" | "prsOpened" | "prsMerged" | "reviews";

export interface TeamActivityTableProps {
  contributors: TeamContributor[];
}

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "commits", label: "Commits" },
  { key: "prsOpened", label: "PRs opened" },
  { key: "prsMerged", label: "PRs merged" },
  { key: "reviews", label: "Reviews" },
];

export function TeamActivityTable({ contributors }: TeamActivityTableProps) {
  const [sortBy, setSortBy] = useState<SortKey>("commits");
  const sorted = [...contributors].sort((a, b) => b[sortBy] - a[sortBy]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500 dark:border-gray-800">
            <th className="py-2 pr-4 font-medium">Contributor</th>
            {COLUMNS.map((c) => (
              <th key={c.key} className="px-3 py-2 text-right font-medium">
                <button
                  type="button"
                  onClick={() => setSortBy(c.key)}
                  className={`hover:text-gray-900 dark:hover:text-gray-100 ${sortBy === c.key ? "text-gray-900 dark:text-gray-100" : ""}`}
                >
                  {c.label}
                  {sortBy === c.key ? " ↓" : ""}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((c) => (
            <tr key={c.id} className="border-b border-gray-100 dark:border-gray-800/60">
              <td className="flex items-center gap-2 py-2 pr-4">
                {c.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.avatarUrl} alt="" className="h-6 w-6 rounded-full" />
                ) : (
                  <span className="h-6 w-6 rounded-full bg-gray-200 dark:bg-gray-700" />
                )}
                <span className="text-gray-800 dark:text-gray-200">{c.login ?? "unknown"}</span>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{c.commits}</td>
              <td className="px-3 py-2 text-right tabular-nums">{c.prsOpened}</td>
              <td className="px-3 py-2 text-right tabular-nums">{c.prsMerged}</td>
              <td className="px-3 py-2 text-right tabular-nums">{c.reviews}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
