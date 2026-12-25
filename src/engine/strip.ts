import type { Settings } from "../rules/settings.ts";
import { gapInWords, reachesThreshold } from "./flags.ts";
import { meanToNumber, TICKS_PER_UNIT } from "./money.ts";
import type { Gap, Mean, Ratio } from "./types.ts";

/** The pay range around the men's average that is not flagged. The edges themselves are flagged. In ticks. */
export interface StripBand {
  low: Ratio;
  /** Null when only lower pay for women is flagged: the band has no upper edge. */
  high: Ratio | null;
}

export function stripBand(men: Mean, settings: Pick<Settings, "flagThresholdBps" | "flagDirection">): StripBand {
  const den = BigInt(men.n) * 10_000n;
  const bps = BigInt(settings.flagThresholdBps);
  return {
    low: { num: men.sum * (10_000n - bps), den },
    high: settings.flagDirection === "either" ? { num: men.sum * (10_000n + bps), den } : null,
  };
}

/** True when the women's average is on or beyond an edge of the band. The same test as the flag, seen from the picture. */
export function outsideBand(women: Mean, band: StripBand): boolean {
  const n = BigInt(women.n);
  return women.sum * band.low.den <= band.low.num * n || (band.high !== null && women.sum * band.high.den >= band.high.num * n);
}

/** For drawing only. */
export const ratioToPay = (r: Ratio) => Number(r.num) / Number(r.den) / TICKS_PER_UNIT;

export interface StripAverages {
  men: number;
  women: number;
  low: number;
  high: number | null;
  label: string;
  flagged: boolean;
}

/** The averages, band and label to draw for a gap, in currency units. Null when there is nothing to compare. */
export function stripAverages(gap: Gap, settings: Pick<Settings, "flagThresholdBps" | "flagDirection">): StripAverages | null {
  if (!gap.ok) return null;
  const band = stripBand(gap.men, settings);
  return {
    men: meanToNumber(gap.men) / TICKS_PER_UNIT,
    women: meanToNumber(gap.women) / TICKS_PER_UNIT,
    low: ratioToPay(band.low),
    high: band.high && ratioToPay(band.high),
    label: gapInWords(gap.gap, settings.flagThresholdBps, "").replace(/^paid /, "").trim(),
    flagged: reachesThreshold(gap, settings),
  };
}

export interface Scale {
  min: number;
  max: number;
  /** Pay to a place between 0 and 1. Equal distances are equal percentages, so a 5% band has one width everywhere. */
  at: (pay: number) => number;
  /** The reverse, for dragging. */
  pay: (place: number) => number;
  ticks: number[];
}

export function payScale(pays: number[]): Scale {
  const above = pays.filter((p) => p > 0);
  const min = above.reduce((a, b) => Math.min(a, b), Infinity) * 0.97;
  const max = above.reduce((a, b) => Math.max(a, b), 0) * 1.03;
  if (!(max > min)) return payScale([9, 11]);
  const [from, span] = [Math.log(min), Math.log(max) - Math.log(min)];
  return {
    min,
    max,
    at: (pay) => (pay <= min ? 0 : pay >= max ? 1 : (Math.log(pay) - from) / span),
    pay: (place) => Math.exp(from + Math.min(1, Math.max(0, place)) * span),
    ticks: niceTicks(min, max),
  };
}

function niceTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  if (max / min > 2.5) {
    for (let k = Math.floor(Math.log10(min)); k <= Math.log10(max); k++)
      for (const m of [1, 1.5, 2, 3, 4, 6]) ticks.push(m * 10 ** k);
  } else {
    const raw = (max - min) / 6;
    const size = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * size).find((s) => s >= raw)!;
    for (let i = Math.ceil(min / step); i * step <= max; i++) ticks.push(i * step);
  }
  return ticks.map((t) => Number(t.toPrecision(6))).filter((t) => t >= min && t <= max);
}

/** Places marks in columns of `size` pixels. Returns the column centre and the level in the stack, from 0. */
export function stack(xs: number[], size: number): { x: number; level: number }[] {
  const used = new Map<number, number>();
  return xs.map((x) => {
    const column = Math.round(x / size);
    const level = used.get(column) ?? 0;
    used.set(column, level + 1);
    return { x: column * size, level };
  });
}
