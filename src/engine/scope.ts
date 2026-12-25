import { REPORTING_TIERS } from "../rules/directive.ts";

export type Scope =
  | { duty: true; firstReport: string; everyYears: number; article: string; min: number }
  | { duty: false };

/** Article 9(2)-(5). The headcount is what the user typed, never the number of imported rows. */
export function reportingScope(headcount: number): Scope {
  const tier = REPORTING_TIERS.find((t) => headcount >= t.min);
  return tier ? { duty: true, ...tier } : { duty: false };
}
