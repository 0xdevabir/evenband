import { addMonths } from "./dates.ts";
import { meanGap } from "./stats.ts";
import type { Gap, PaidWorker, Ratio } from "./types.ts";

export type BreakdownBy = "location" | "performance" | "tenure";
export const TENURE = ["Under 2 years", "2 to under 5 years", "5 years and over"] as const;
export const NOT_GIVEN = "Not given";

/** Years of service on the last day of the period. The 2-year and 5-year days themselves count as reached. */
export function tenureGroup(startDate: string, periodEnd: string): (typeof TENURE)[number] {
  if (addMonths(startDate, 24) > periodEnd) return TENURE[0];
  return addMonths(startDate, 60) > periodEnd ? TENURE[1] : TENURE[2];
}

export interface Breakdown {
  by: BreakdownBy;
  groups: { key: string; nWomen: number; nMen: number; gap: Gap }[];
  /** Smallest and largest gap inside the groups, where one can be worked out. */
  range: { low: Ratio; high: Ratio } | null;
}

const compare = (a: Ratio, b: Ratio) => {
  const d = a.num * b.den - b.num * a.den;
  return d < 0n ? -1 : d > 0n ? 1 : 0;
};

/** The total pay gap inside each site, rating or length of service. Null when the file has no such column. */
export function breakdown(workers: PaidWorker[], by: BreakdownBy, periodEnd: string): Breakdown | null {
  const keyOf = (w: PaidWorker) => (by === "tenure" ? w.startDate && tenureGroup(w.startDate, periodEnd) : w[by]) || NOT_GIVEN;
  const groups = new Map<string, PaidWorker[]>();
  for (const w of workers) groups.set(keyOf(w), [...(groups.get(keyOf(w)) ?? []), w]);
  if ([...groups.keys()].every((k) => k === NOT_GIVEN)) return null;

  const rank = (key: string) => (key === NOT_GIVEN ? 1e6 : by === "tenure" ? TENURE.indexOf(key as (typeof TENURE)[number]) : 0);
  const rows = [...groups]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "en", { numeric: true }))
    .map(([key, list]) => {
      const gap = meanGap(list, (w) => w.totalTicks);
      return { key, nWomen: gap.nWomen, nMen: gap.nMen, gap };
    });
  const gaps = rows.flatMap((r) => (r.gap.ok ? [r.gap.gap] : [])).sort(compare);
  return { by, groups: rows, range: gaps.length ? { low: gaps[0]!, high: gaps[gaps.length - 1]! } : null };
}
