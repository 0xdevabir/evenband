import { daysInclusive } from "../engine/dates.ts";
import { centsToFixed, ticksToFixed } from "../engine/money.ts";
import { disclosure } from "../engine/privacy.ts";
import { bySex, mean } from "../engine/stats.ts";
import type { PaidWorker, Worker } from "../engine/types.ts";
import type { Settings } from "../rules/settings.ts";

/** Gross pay as decimal strings in the file's currency. */
export interface PayLevel {
  period: string;
  /** Null when the worker had no paid hours to divide by. */
  hourly: string | null;
}

export type Letter =
  | { state: "blocked" | "no_category" }
  | {
      state: "ready";
      own: PayLevel & { base: string; variable: string };
      /** Null for a sex that has nobody in the category. */
      averages: { shown: true; warn: boolean; women: PayLevel | null; men: PayLevel | null } | { shown: false };
    };

const cents = (n: number) => centsToFixed({ sum: BigInt(n), n: 1 });
const paid = (w: Worker): w is PaidWorker => "totalTicks" in w;

function level(group: PaidWorker[]): PayLevel | null {
  if (group.length === 0) return null;
  return {
    period: centsToFixed(mean(group.map((w) => w.baseCents + w.varCents))),
    hourly: ticksToFixed(mean(group.map((w) => w.totalTicks))),
  };
}

/** What one worker is told under Article 7(1). `category` is everyone in the category with paid hours. */
export function buildLetter(worker: Worker | PaidWorker, category: PaidWorker[], settings: Pick<Settings, "smallGroupRule" | "minGroupSize">): Letter {
  if (worker.categoryKey === null) return { state: "no_category" };
  const { women, men } = bySex(category);
  const rule = disclosure(women.length, men.length, settings);
  if (rule === "blocked") return { state: "blocked" };
  return {
    state: "ready",
    own: {
      period: cents(worker.baseCents + worker.varCents),
      hourly: paid(worker) ? ticksToFixed({ sum: BigInt(worker.totalTicks), n: 1 }) : null,
      base: cents(worker.baseCents),
      variable: cents(worker.varCents),
    },
    averages: rule === "restricted" ? { shown: false } : { shown: true, warn: rule === "warn", women: level(women), men: level(men) },
  };
}

/** Article 7 speaks of gross annual pay. A shorter reference period must not be called a year. */
export const isFullYear = (start: string, end: string) => [365, 366].includes(daysInclusive(start, end));
