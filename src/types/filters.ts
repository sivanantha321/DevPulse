/**
 * src/types/filters.ts — dashboard filter state (mirrors URL search params).
 */

export interface FilterValue {
  from: string;
  to: string;
  repoId?: string;
  granularity?: "day" | "week";
}

/** Builds a metrics query string from the active filters. */
export function toQueryString(value: FilterValue): string {
  const p = new URLSearchParams({ from: value.from, to: value.to });
  if (value.repoId) p.set("repoId", value.repoId);
  if (value.granularity) p.set("granularity", value.granularity);
  return p.toString();
}
