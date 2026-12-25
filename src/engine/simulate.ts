import type { Settings } from "../rules/settings.ts";
import { reachesThreshold } from "./flags.ts";
import { divRoundHalfUp, TICKS_PER_CENT } from "./money.ts";
import { bySex, gapBetween, mean } from "./stats.ts";
import type { Gap, Mean, PaidWorker } from "./types.ts";

/** What a simulation needs to know about a person. */
export type SimWorker = Pick<PaidWorker, "id" | "sex" | "baseTicks" | "varTicks" | "totalTicks" | "hoursHundredths" | "yearlyHoursHundredths">;
export type FlagSettings = Pick<Settings, "flagThresholdBps" | "flagBasis" | "flagDirection">;

export type Plan =
  /** Everyone in the category whose basic hourly pay is under the floor is raised to it. Women and men alike. */
  | { mode: "floor"; floorCents: number }
  /** Chosen people get a percentage more basic pay. */
  | { mode: "percent"; ids: string[]; bps: number }
  /** Chosen people are raised to a basic hourly amount. Nobody is lowered. */
  | { mode: "amount"; ids: string[]; cents: number };

/** Basic hourly pay after the plan, in ticks. Variable pay stays as it is. */
export function newBase(plan: Plan): (w: SimWorker) => number {
  if (plan.mode === "floor") return (w) => Math.max(w.baseTicks, plan.floorCents * TICKS_PER_CENT);
  const chosen = new Set(plan.ids);
  if (plan.mode === "amount") return (w) => (chosen.has(w.id) ? Math.max(w.baseTicks, plan.cents * TICKS_PER_CENT) : w.baseTicks);
  return (w) => (chosen.has(w.id) ? Number(divRoundHalfUp(BigInt(w.baseTicks) * BigInt(10_000 + plan.bps), 10_000n)) : w.baseTicks);
}

export interface CompanyAverages {
  men: Mean;
  women: Mean;
}
export const companyAverages = (paid: SimWorker[]): CompanyAverages => {
  const { men, women } = bySex(paid);
  return { men: mean(men.map((w) => w.totalTicks)), women: mean(women.map((w) => w.totalTicks)) };
};

export interface Simulation {
  /** Raise per hour in ticks, for each person who gets one. */
  raises: Map<string, number>;
  raised: { women: number; men: number; other: number };
  category: Gap;
  flagged: boolean;
  company: Gap;
  /** Yearly cost in cents, before employer costs. */
  costCents: number;
  /** Raised people costed on paid hours in the period, because their weekly hours are not known. */
  costedOnPeriodHours: number;
}

export function simulate(category: SimWorker[], company: CompanyAverages, plan: Plan, settings: FlagSettings): Simulation {
  const after = newBase(plan);
  const raises = new Map<string, number>();
  const raised = { women: 0, men: 0, other: 0 };
  const added = { women: 0n, men: 0n };
  let cost = 0n;
  let costedOnPeriodHours = 0;
  for (const w of category) {
    const raise = after(w) - w.baseTicks;
    if (raise <= 0) continue;
    raises.set(w.id, raise);
    raised[w.sex === "F" ? "women" : w.sex === "M" ? "men" : "other"]++;
    if (w.sex !== "X") added[w.sex === "F" ? "women" : "men"] += BigInt(raise);
    if (w.yearlyHoursHundredths == null) costedOnPeriodHours++;
    cost += BigInt(raise) * BigInt(w.yearlyHoursHundredths ?? w.hoursHundredths);
  }

  const gap = (pick: (w: SimWorker) => number) => {
    const { men, women } = bySex(category);
    return gapBetween(mean(men.map(pick)), mean(women.map(pick)));
  };
  const total = gap((w) => w.totalTicks + (raises.get(w.id) ?? 0));
  const flagged =
    reachesThreshold(total, settings) ||
    (settings.flagBasis === "any" && (reachesThreshold(gap((w) => w.baseTicks + (raises.get(w.id) ?? 0)), settings) || reachesThreshold(gap((w) => w.varTicks), settings)));

  return {
    raises,
    raised,
    category: total,
    flagged,
    company: gapBetween({ ...company.men, sum: company.men.sum + added.men }, { ...company.women, sum: company.women.sum + added.women }),
    costCents: Number(divRoundHalfUp(cost, 10_000n)),
    costedOnPeriodHours,
  };
}

/** Lowest and highest floor worth trying, in cents: the range of basic hourly pay in the category. The lowest raises nobody. */
export function floorRange(category: SimWorker[]): { min: number; max: number } {
  const pays = category.map((w) => w.baseTicks / TICKS_PER_CENT);
  return { min: Math.floor(pays.reduce((a, b) => Math.min(a, b), Infinity)), max: Math.ceil(pays.reduce((a, b) => Math.max(a, b), 0)) };
}

/**
 * The first floor, trying every cent upwards, at which the category is no longer flagged.
 * Null when none works, for example when variable pay alone keeps the gap open.
 */
export function lowestFloor(category: SimWorker[], settings: FlagSettings): number | null {
  const side = (sex: "F" | "M") => {
    const people = category.filter((w) => w.sex === sex).sort((a, b) => a.baseTicks - b.baseTicks);
    let below = 0;
    let rest = people.reduce((sum, w) => sum + w.baseTicks, 0);
    const variable = people.reduce((sum, w) => sum + (w.totalTicks - w.baseTicks), 0);
    return {
      n: people.length,
      /** Sum of basic pay at this floor. Floors must come in rising order. */
      at(floor: number) {
        while (below < people.length && people[below]!.baseTicks < floor) rest -= people[below++]!.baseTicks;
        return below * floor + rest;
      },
      variable,
      varOnly: mean(people.map((w) => w.varTicks)),
    };
  };
  const [men, women] = [side("M"), side("F")];
  if (men.n === 0 || women.n === 0) return null;
  const any = settings.flagBasis === "any";
  if (any && reachesThreshold(gapBetween(men.varOnly, women.varOnly), settings)) return null;
  const reaches = (m: number, w: number) => reachesThreshold(gapBetween({ sum: BigInt(m), n: men.n }, { sum: BigInt(w), n: women.n }), settings);

  const { min, max } = floorRange(category);
  for (let cents = min; cents <= max; cents++) {
    const floor = cents * TICKS_PER_CENT;
    const [m, w] = [men.at(floor), women.at(floor)];
    if (!reaches(m + men.variable, w + women.variable) && !(any && reaches(m, w))) return cents;
  }
  return null;
}
