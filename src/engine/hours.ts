import { daysInclusive } from "./dates.ts";
import { divRoundHalfUp } from "./money.ts";

export interface HoursInput {
  weeklyHoursH: number | null;
  hoursGivenH: number | null;
  unpaidH: number;
  overtimeH: number;
  startDate: string | null;
  endDate: string | null;
}

export interface Period {
  periodStart: string;
  periodEnd: string;
}

/** Calendar days employed inside the period, both ends included. */
export function daysEmployed(worker: Pick<HoursInput, "startDate" | "endDate">, period: Period): number {
  const start = worker.startDate && worker.startDate > period.periodStart ? worker.startDate : period.periodStart;
  const end = worker.endDate && worker.endDate < period.periodEnd ? worker.endDate : period.periodEnd;
  return Math.max(0, daysInclusive(start, end));
}

/** weekly hours x days / 7, in hundredths, rounded half up. */
export const weeklyToPeriodHours = (weeklyHoursH: number, days: number) =>
  Number(divRoundHalfUp(BigInt(weeklyHoursH) * BigInt(days), 7n));

/** Contracted hours before unpaid absence is taken off. */
export function contractedHours(worker: HoursInput, period: Period): number {
  if (worker.hoursGivenH !== null) return worker.hoursGivenH;
  return weeklyToPeriodHours(worker.weeklyHoursH ?? 0, daysEmployed(worker, period));
}

/** Paid hours H. Zero or less means the worker has no paid hours and is left out of pay measures. */
export function paidHours(
  worker: HoursInput,
  period: Period,
  basis: "contractual" | "contractual_plus_overtime",
): number {
  const overtime = basis === "contractual_plus_overtime" ? worker.overtimeH : 0;
  return contractedHours(worker, period) - worker.unpaidH + overtime;
}

/** Hours a raise is paid for over a full year. */
export const yearlyHours = (weeklyHoursH: number) => weeklyToPeriodHours(weeklyHoursH, 365);
