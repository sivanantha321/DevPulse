/**
 * src/components/ui/StatTile.tsx — a single labelled metric value.
 */

export interface StatTileProps {
  label: string;
  value: string | number;
  hint?: string;
  /** Accent colour for the value; defaults to neutral. */
  tone?: "neutral" | "green" | "purple" | "red";
}

const TONE: Record<NonNullable<StatTileProps["tone"]>, string> = {
  neutral: "text-gray-900 dark:text-gray-100",
  green: "text-emerald-600 dark:text-emerald-400",
  purple: "text-violet-600 dark:text-violet-400",
  red: "text-rose-600 dark:text-rose-400",
};

export function StatTile({ label, value, hint, tone = "neutral" }: StatTileProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-950/40">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${TONE[tone]}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">{hint}</p> : null}
    </div>
  );
}
