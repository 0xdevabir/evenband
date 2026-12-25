import type { Settings } from "../rules/settings.ts";
import { addMonths } from "./dates.ts";
import type { CategoryMeasure } from "./measures.ts";
import { ratioToFixed } from "./money.ts";
import type { Gap, Ratio } from "./types.ts";

type FlagSettings = Pick<Settings, "flagThresholdBps" | "flagBasis" | "flagDirection">;

/**
 * True when the gap is at least the threshold, on exact integers:
 * |sumM x nF - sumF x nM| x 10,000 >= threshold x (sumM x nF).
 * Exactly 5% counts, because Article 10 says "at least".
 */
export function reachesThreshold(gap: Gap, settings: Pick<FlagSettings, "flagThresholdBps" | "flagDirection">): boolean {
  if (!gap.ok) return false;
  const { num, den } = gap.gap;
  if (settings.flagDirection === "women_lower" && num <= 0n) return false;
  const size = num < 0n ? -num : num;
  return size * 10_000n >= BigInt(settings.flagThresholdBps) * den;
}

export interface CategoryFlag {
  flagged: boolean;
  /** Which figures reach the threshold on their own. */
  reached: { total: boolean; base: boolean; variable: boolean };
  /** Not flagged, but basic or variable pay alone reaches the threshold. */
  watch: ("base" | "variable")[];
}

export function flagCategory(category: Pick<CategoryMeasure, "total" | "base" | "variable">, settings: FlagSettings): CategoryFlag {
  const reached = {
    total: reachesThreshold(category.total, settings),
    base: reachesThreshold(category.base, settings),
    variable: reachesThreshold(category.variable, settings),
  };
  const flagged = settings.flagBasis === "any" ? reached.total || reached.base || reached.variable : reached.total;
  return {
    flagged,
    reached,
    watch: flagged ? [] : (["base", "variable"] as const).filter((part) => reached[part]),
  };
}

/**
 * A gap for display with 2 decimals. A gap below the threshold never shows the threshold itself,
 * so "5.00%" cannot sit next to "not flagged".
 */
export function displayGap(gap: Ratio, thresholdBps: number): string {
  const size: Ratio = { num: gap.num < 0n ? -gap.num : gap.num, den: gap.den };
  const threshold = ratioToFixed(BigInt(thresholdBps), 100n, 2);
  const shown = ratioToFixed(size.num * 100n, size.den, 2);
  const below = size.num * 10_000n < BigInt(thresholdBps) * size.den;
  if (below && Number(shown) >= Number(threshold)) return `just under ${Number(threshold)}%`;
  return `${gap.num < 0n && Number(shown) > 0 ? "-" : ""}${shown}%`;
}

/** "paid 6.82% less per hour on average" and so on. */
export function gapInWords(gap: Ratio, thresholdBps: number, per = "per hour on average"): string {
  if (gap.num === 0n) return `paid the same ${per}`;
  const size = displayGap({ num: gap.num < 0n ? -gap.num : gap.num, den: gap.den }, thresholdBps);
  if (size === "0.00%") return `paid less than 0.01% ${gap.num > 0n ? "less" : "more"} ${per}`;
  return `paid ${size} ${gap.num > 0n ? "less" : "more"} ${per}`;
}

export type FlagStatus = "needs_review" | "reason_recorded" | "remedy_planned" | "remedied" | "joint_assessment_likely";

export interface ReviewState {
  readyAt: string | null;
  repsView: "not_consulted" | "agreed" | "did_not_agree" | null;
  remedyNote: string | null;
  remedyDue: string | null;
  /** Completion date entered by the user, or the date of a later import where the flag is gone. */
  remediedAt: string | null;
}

export interface FlagStanding {
  status: FlagStatus;
  /** False while more work is needed, including when representatives did not agree with the reason. */
  settled: boolean;
  repsDisagree: boolean;
  /** Six months (by default) after the report was submitted. Null until a submission date is recorded. */
  deadline: string | null;
  deadlinePassed: boolean;
}

/** The status of a flagged category. Always worked out from the records, never typed in. */
export function flagStanding(
  review: ReviewState | null,
  submittedOn: string | null,
  today: string,
  remedyMonths: number,
): FlagStanding {
  const deadline = submittedOn ? addMonths(submittedOn, remedyMonths) : null;
  // "Within six months" includes the last day.
  const deadlinePassed = deadline !== null && today > deadline;
  const repsDisagree = review?.repsView === "did_not_agree";
  const reason = Boolean(review?.readyAt);
  const reasonSettled = reason && !repsDisagree;
  const at = (status: FlagStatus, settled: boolean): FlagStanding => ({ status, settled, repsDisagree, deadline, deadlinePassed });

  if (review?.remediedAt && review.remediedAt <= today) return at("remedied", true);
  if (reasonSettled) return at("reason_recorded", true);
  if (deadlinePassed) return at("joint_assessment_likely", false);
  if (review?.remedyNote && review.remedyDue) return at("remedy_planned", false);
  if (reason) return at("reason_recorded", false);
  return at("needs_review", false);
}
