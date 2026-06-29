/**
 * src/components/DashboardHeader.tsx — page title + sync control (Server Component).
 */

import { SyncButton } from "./SyncButton";

export interface DashboardHeaderProps {
  isAdmin: boolean;
}

export function DashboardHeader({ isAdmin }: DashboardHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Dashboard</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Commit frequency, PR stats, and team activity.
        </p>
      </div>
      <SyncButton isAdmin={isAdmin} />
    </header>
  );
}
