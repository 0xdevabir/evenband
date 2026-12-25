import type { Mean, Ratio } from "./types.ts";

export const TICKS_PER_UNIT = 10_000;
export const TICKS_PER_CENT = 100;

/** Integer division of a non-negative number, rounded half up. */
export function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Hourly pay in ticks: cents x 10,000 / hundredths of an hour, rounded half up. */
export function hourlyTicks(cents: number, hoursHundredths: number): number {
  if (hoursHundredths <= 0) throw new RangeError("Hours must be above zero.");
  return Number(divRoundHalfUp(BigInt(cents) * 10_000n, BigInt(hoursHundredths)));
}

const abs = (n: bigint) => (n < 0n ? -n : n);

/** A fraction as a decimal string with fixed places, rounded half away from zero. */
export function ratioToFixed(num: bigint, den: bigint, places: number): string {
  const scale = 10n ** BigInt(places);
  const scaled = divRoundHalfUp(abs(num) * scale, den);
  const negative = num < 0n && scaled > 0n;
  const whole = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(places, "0");
  return `${negative ? "-" : ""}${whole}${places ? `.${fraction}` : ""}`;
}

/** A gap as a percentage, for example "6.8182" with 4 places. */
export const percentToFixed = (gap: Ratio, places = 2) => ratioToFixed(gap.num * 100n, gap.den, places);

/** An average held in ticks, as currency units. */
export const ticksToFixed = (mean: Mean, places = 2) => ratioToFixed(mean.sum, BigInt(mean.n) * BigInt(TICKS_PER_UNIT), places);

/** An average held in cents, as currency units. */
export const centsToFixed = (mean: Mean, places = 2) => ratioToFixed(mean.sum, BigInt(mean.n) * 100n, places);

/** For drawing only. Never compare the result with a threshold. */
export const meanToNumber = (mean: Mean) => Number(mean.sum) / mean.n;
