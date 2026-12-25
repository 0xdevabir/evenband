import type { Plan, Simulation } from "../engine/simulate.ts";
import { money, presentGap, type GapView } from "./present.ts";

/** What a scenario changes, in one line. */
export function planInWords(plan: Plan, currency: string): string {
  if (plan.mode === "floor") return `Basic pay of at least ${money(String(plan.floorCents / 100), currency)} an hour for everyone`;
  const who = `${plan.ids.length} chosen ${plan.ids.length === 1 ? "person" : "people"}`;
  return plan.mode === "percent" ? `${plan.bps / 100}% more basic pay for ${who}` : `Basic pay of ${money(String(plan.cents / 100), currency)} an hour for ${who}`;
}

export interface SimulationView {
  category: GapView;
  company: GapView;
  flagged: boolean;
  raised: string;
  cost: string;
  /** Null when no employer cost percentage is set. */
  employer: string | null;
  /** How the yearly hours behind the cost were found. */
  hours: string;
}

export function presentSimulation(result: Simulation, employerBps: number, thresholdBps: number, currency: string): SimulationView {
  const { women, men, other } = result.raised;
  const all = women + men + other;
  const whole = (cents: number) => money(String(cents / 100), currency, 0);
  return {
    category: presentGap(result.category, thresholdBps),
    company: presentGap(result.company, thresholdBps),
    flagged: result.flagged,
    raised: all === 0 ? "Nobody" : [`${women} ${women === 1 ? "woman" : "women"}`, `${men} ${men === 1 ? "man" : "men"}`, ...(other ? [`${other} other`] : [])].join(", "),
    cost: whole(result.costCents),
    employer: employerBps > 0 ? whole(Math.round((result.costCents * employerBps) / 10_000)) : null,
    hours:
      result.costedOnPeriodHours === 0
        ? "weekly hours x 365 / 7"
        : result.costedOnPeriodHours === all
          ? "paid hours in the period, because the file has no weekly hours"
          : `weekly hours x 365 / 7, or paid hours in the period for the ${result.costedOnPeriodHours} without weekly hours`,
  };
}
