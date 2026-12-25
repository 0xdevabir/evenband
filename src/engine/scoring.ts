import type { Criterion } from "../rules/settings.ts";

export type Levels = Record<Criterion, number>;
export type PartialLevels = Record<Criterion, number | null>;
export type Weights = Record<Criterion, number>;

export const MAX_BAND = 8;
/** Points from a band edge at which a job is shown as "near the line". */
export const NEAR_LINE_POINTS = 10;

export const isScored = (levels: PartialLevels): levels is Levels => Object.values(levels).every((v) => v !== null);

/** Sum of weight x level: 100 to 500 when the weights add up to 100. */
export const jobPoints = (levels: Levels, weights: Weights) =>
  weights.skills * levels.skills +
  weights.effort * levels.effort +
  weights.responsibility * levels.responsibility +
  weights.conditions * levels.conditions;

export const bandFor = (points: number, width: number) => Math.min(MAX_BAND, Math.floor((points - 100) / width) + 1);

export function bandRange(band: number, width: number): { from: number; to: number } {
  const from = 100 + (band - 1) * width;
  return { from, to: band === MAX_BAND ? 500 : Math.min(500, from + width - 1) };
}

/** Within 10 points of an edge between two bands that both exist. */
export function nearLine(points: number, width: number): boolean {
  for (let edge = 100 + width, k = 1; k < MAX_BAND && edge <= 500; k++, edge += width) {
    if (Math.abs(points - edge) <= NEAR_LINE_POINTS) return true;
  }
  return false;
}
