"use client";

/**
 * src/components/charts/CommitFrequencyChart.tsx
 * ComposedChart: bars for commit count, line for additions.
 */

import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { CommitBucket } from "@/types/metrics";

export interface CommitFrequencyChartProps {
  series: CommitBucket[];
}

export function CommitFrequencyChart({ series }: CommitFrequencyChartProps) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:opacity-20" />
        <XAxis dataKey="bucket" tick={{ fontSize: 11 }} stroke="#9ca3af" />
        <YAxis yAxisId="left" tick={{ fontSize: 11 }} stroke="#9ca3af" />
        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} stroke="#9ca3af" />
        <Tooltip
          contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
        />
        <Bar yAxisId="left" dataKey="count" name="Commits" fill="#10b981" radius={[3, 3, 0, 0]} />
        <Line yAxisId="right" type="monotone" dataKey="additions" name="Additions" stroke="#8b5cf6" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
