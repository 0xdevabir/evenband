import type { Settings } from "../rules/settings.ts";
import { hourlyTicks } from "./money.ts";
import { quartiles, type Quartiles } from "./quartiles.ts";
import { bySex, meanGap, medianGap } from "./stats.ts";
import type { Gap, PaidWorker, Worker } from "./types.ts";

export interface Receiving {
  received: number;
  of: number;
}

export interface CategoryMeasure {
  key: string;
  nWomen: number;
  nMen: number;
  nOther: number;
  total: Gap;
  base: Gap;
  /** Follows the `variableBase` setting. */
  variable: Gap;
}

export interface Measures {
  /** (a) */ mean: Gap;
  /** (b), both ways of counting. The setting picks the headline. */
  variableMean: { all: Gap; recipients: Gap };
  /** (c) */ median: Gap;
  /** (d) */ variableMedian: { all: Gap; recipients: Gap };
  /** (e) */ receiving: { women: Receiving; men: Receiving };
  /** (f) */ quartiles: Quartiles;
  /** (g) */ categories: CategoryMeasure[];
  /** Same formulas on actual pay in the period, not adjusted for hours. In cents, not ticks. */
  annual: { mean: Gap; median: Gap; variableMean: { all: Gap; recipients: Gap }; variableMedian: { all: Gap; recipients: Gap } };
  counts: { women: number; men: number; other: number; noPaidHours: number; uncategorised: number };
}

/** Works out hourly pay. Workers with no paid hours are returned separately. */
export function payWorkers(workers: Worker[]): { paid: PaidWorker[]; noPaidHours: Worker[] } {
  const paid: PaidWorker[] = [];
  const noPaidHours: Worker[] = [];
  for (const w of workers) {
    if (w.hoursHundredths <= 0) {
      noPaidHours.push(w);
      continue;
    }
    // Each figure comes from cents. Adding two rounded figures would drift.
    paid.push({
      ...w,
      baseTicks: hourlyTicks(w.baseCents, w.hoursHundredths),
      varTicks: hourlyTicks(w.varCents, w.hoursHundredths),
      totalTicks: hourlyTicks(w.baseCents + w.varCents, w.hoursHundredths),
    });
  }
  return { paid, noPaidHours };
}

const receives = (w: Worker) => w.varCents > 0;

function variableGaps(workers: PaidWorker[], pick: (w: PaidWorker) => number, kind: "mean" | "median") {
  const gap = kind === "mean" ? meanGap : medianGap;
  return { all: gap(workers, pick), recipients: gap(workers.filter(receives), pick) };
}

export function categoryMeasure(key: string, workers: PaidWorker[], settings: Pick<Settings, "variableBase">): CategoryMeasure {
  const { men, women } = bySex(workers);
  return {
    key,
    nWomen: women.length,
    nMen: men.length,
    nOther: workers.length - women.length - men.length,
    total: meanGap(workers, (w) => w.totalTicks),
    base: meanGap(workers, (w) => w.baseTicks),
    variable: variableGaps(workers, (w) => w.varTicks, "mean")[settings.variableBase],
  };
}

export function groupByCategory(workers: PaidWorker[]): Map<string, PaidWorker[]> {
  const groups = new Map<string, PaidWorker[]>();
  for (const w of workers) {
    if (w.categoryKey === null) continue;
    const group = groups.get(w.categoryKey);
    if (group) group.push(w);
    else groups.set(w.categoryKey, [w]);
  }
  return new Map([...groups].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })));
}

export function computeMeasures(workers: Worker[], settings: Pick<Settings, "variableBase" | "quartileTies">): Measures {
  const { paid, noPaidHours } = payWorkers(workers);
  const { men, women } = bySex(paid);
  const annual = (w: PaidWorker) => w.baseCents + w.varCents;
  const receiving = (group: PaidWorker[]) => ({ received: group.filter(receives).length, of: group.length });

  return {
    mean: meanGap(paid, (w) => w.totalTicks),
    variableMean: variableGaps(paid, (w) => w.varTicks, "mean"),
    median: medianGap(paid, (w) => w.totalTicks),
    variableMedian: variableGaps(paid, (w) => w.varTicks, "median"),
    receiving: { women: receiving(women), men: receiving(men) },
    quartiles: quartiles(paid, settings.quartileTies),
    categories: [...groupByCategory(paid)].map(([key, group]) => categoryMeasure(key, group, settings)),
    annual: {
      mean: meanGap(paid, annual),
      median: medianGap(paid, annual),
      variableMean: variableGaps(paid, (w) => w.varCents, "mean"),
      variableMedian: variableGaps(paid, (w) => w.varCents, "median"),
    },
    counts: {
      women: women.length,
      men: men.length,
      other: paid.length - women.length - men.length,
      noPaidHours: noPaidHours.length,
      uncategorised: paid.filter((w) => w.categoryKey === null).length,
    },
  };
}
