import { displayGap, gapInWords } from "../engine/flags.ts";
import { centsToFixed, percentToFixed, ticksToFixed } from "../engine/money.ts";
import type { Gap, NotCalculable } from "../engine/types.ts";

/** A gap as text. Plain strings, so a report snapshot can store it and never change. */
export type GapView =
  | {
      ok: true;
      /** "4.96%", or "just under 5%". */
      shown: string;
      /** "4.9618", for the formula and the CSV. */
      exact: string;
      /** "paid 4.96% less per hour on average" */
      words: string;
      men: string;
      women: string;
      nMen: number;
      nWomen: number;
    }
  | { ok: false; reason: NotCalculable; nMen: number; nWomen: number };

export function presentGap(gap: Gap, thresholdBps: number, unit: "hour" | "period" = "hour", per = "per hour on average"): GapView {
  if (!gap.ok) return gap;
  const amount = unit === "hour" ? ticksToFixed : centsToFixed;
  return {
    ok: true,
    shown: displayGap(gap.gap, thresholdBps),
    exact: percentToFixed(gap.gap, 4),
    words: gapInWords(gap.gap, thresholdBps, per),
    men: amount(gap.men, 4),
    women: amount(gap.women, 4),
    nMen: gap.nMen,
    nWomen: gap.nWomen,
  };
}

export const NOT_CALCULABLE: Record<NotCalculable, string> = {
  no_men: "there are no men to compare with",
  no_women: "there are no women to compare",
  male_reference_zero: "the men's figure is 0, so there is nothing to divide by",
  too_few_workers: "four equal groups need at least 4 workers",
};

/** An amount held as a decimal string. Intl keeps strings exact. */
export function money(amount: string, currency: string, places = 2): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, minimumFractionDigits: places, maximumFractionDigits: places }).format(
    amount as Intl.StringNumericLiteral,
  );
}

export const share = (part: number, of: number, places = 2) => (of ? `${((100 * part) / of).toFixed(places)}%` : "none");
/** People in a pay quarter. Fractions appear when tied pay sits on a boundary. */
export const people = (n: number) => (Math.abs(n - Math.round(n)) < 1e-9 ? String(Math.round(n)) : n.toFixed(2));
