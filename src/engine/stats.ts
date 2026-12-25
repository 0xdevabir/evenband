import type { Gap, Mean, PaidWorker, Sex } from "./types.ts";

export type Pick = (worker: PaidWorker) => number;

export function mean(values: number[]): Mean {
  let sum = 0n;
  for (const value of values) sum += BigInt(value);
  return { sum, n: values.length };
}

/** The middle value, or the exact mean of the two middle values. */
export function median(values: number[]): Mean {
  if (values.length === 0) return { sum: 0n, n: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  if (sorted.length % 2 === 1) return { sum: BigInt(sorted[middle]!), n: 1 };
  return { sum: BigInt(sorted[middle - 1]!) + BigInt(sorted[middle]!), n: 2 };
}

/** (men - women) / men as an exact fraction. Positive means women are paid less. */
export function gapBetween(men: Mean, women: Mean, nMen = men.n, nWomen = women.n): Gap {
  if (nMen === 0) return { ok: false, reason: "no_men", nMen, nWomen };
  if (nWomen === 0) return { ok: false, reason: "no_women", nMen, nWomen };
  if (men.sum <= 0n) return { ok: false, reason: "male_reference_zero", nMen, nWomen };
  const menScaled = men.sum * BigInt(women.n);
  return {
    ok: true,
    gap: { num: menScaled - women.sum * BigInt(men.n), den: menScaled },
    men,
    women,
    nMen,
    nWomen,
  };
}

export function bySex<T extends { sex: Sex }>(workers: T[]) {
  return { men: workers.filter((w) => w.sex === "M"), women: workers.filter((w) => w.sex === "F") };
}

/** Mean of each person's own hourly figure. Never total pay over total hours. */
export function meanGap(workers: PaidWorker[], pick: Pick): Gap {
  const { men, women } = bySex(workers);
  return gapBetween(mean(men.map(pick)), mean(women.map(pick)));
}

export function medianGap(workers: PaidWorker[], pick: Pick): Gap {
  const { men, women } = bySex(workers);
  return gapBetween(median(men.map(pick)), median(women.map(pick)), men.length, women.length);
}
