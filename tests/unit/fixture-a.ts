import type { Sex, Worker } from "@/engine/types";

type Row = [id: string, sex: Sex, category: string, hours: number, base: number, variable: number];

/** PRD 2.7, Fixture A. */
const rows: Row[] = [
  ["M1", "M", "C3", 2000, 40_000, 4_000],
  ["M2", "M", "C3", 2000, 44_000, 0],
  ["M3", "M", "C3", 1000, 21_000, 1_000],
  ["W1", "F", "C3", 2000, 38_000, 2_000],
  ["W2", "F", "C3", 1000, 20_000, 0],
  ["W3", "F", "C3", 2000, 42_000, 1_000],
  ["M4", "M", "C5", 2000, 60_000, 6_000],
  ["M5", "M", "C5", 2000, 64_000, 0],
  ["W4", "F", "C5", 2000, 62_000, 3_000],
  ["W5", "F", "C5", 1000, 30_000, 500],
];

export const fixtureA = (): Worker[] =>
  rows.map(([id, sex, categoryKey, hours, base, variable]) => ({
    id,
    sex,
    categoryKey,
    hoursHundredths: hours * 100,
    baseCents: base * 100,
    varCents: variable * 100,
  }));

/** One hour of work each, so hourly pay equals the amounts given. */
export const hourly = (id: string, sex: Sex, base: number, variable = 0, categoryKey: string | null = "C"): Worker => ({
  id,
  sex,
  categoryKey,
  hoursHundredths: 10_000,
  baseCents: Math.round(base * 10_000),
  varCents: Math.round(variable * 10_000),
});

export function shuffled<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  let state = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    const j = state % (i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
