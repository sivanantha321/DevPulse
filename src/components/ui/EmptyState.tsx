/**
 * src/components/ui/EmptyState.tsx — shown when a query returns no data.
 */

export interface EmptyStateProps {
  message?: string;
  hint?: string;
}

export function EmptyState({
  message = "No data for this range",
  hint = "Try widening the date range or running a sync.",
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-10 text-center">
      <svg className="h-8 w-8 text-gray-300 dark:text-gray-600" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="text-sm font-medium text-gray-600 dark:text-gray-300">{message}</p>
      <p className="text-xs text-gray-400 dark:text-gray-500">{hint}</p>
    </div>
  );
}
