export type Sex = "F" | "M" | "X";

/** One worker as the engine sees them. Money in cents, hours in hundredths of an hour. */
export interface Worker {
  id: string;
  sex: Sex;
  /** Null until the worker's job has been placed in a category. */
  categoryKey: string | null;
  baseCents: number;
  varCents: number;
  /** Paid hours H in the period, after absence. */
  hoursHundredths: number;
  /** Yearly contracted hours used to cost a raise. Null when weekly hours are not known. */
  yearlyHoursHundredths?: number | null;
  location?: string | null;
  performance?: string | null;
  startDate?: string | null;
}

/** Hourly pay in ticks. One tick is 1/10,000 of the currency unit. */
export interface PaidWorker extends Worker {
  baseTicks: number;
  varTicks: number;
  totalTicks: number;
}

/** An exact average or median: `sum / n`. Never rounded, only formatted. */
export interface Mean {
  sum: bigint;
  n: number;
}

/** An exact fraction. The denominator is always positive. */
export interface Ratio {
  num: bigint;
  den: bigint;
}

export type NotCalculable =
  | "no_men"
  | "no_women"
  | "male_reference_zero"
  | "too_few_workers";

export type Gap =
  | { ok: true; gap: Ratio; men: Mean; women: Mean; nMen: number; nWomen: number }
  | { ok: false; reason: NotCalculable; nMen: number; nWomen: number };
