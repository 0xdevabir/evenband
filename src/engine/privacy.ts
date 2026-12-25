import type { Settings } from "../rules/settings.ts";

/**
 * What to do with averages for a category.
 * - show: the group is large enough
 * - blocked: small group, and the user has not said what national law allows
 * - restricted: small group, figures replaced by a pointer to representatives, inspectorate or equality body
 * - warn: small group, figures shown after a warning to the HR user
 */
export type Disclosure = "show" | "blocked" | "restricted" | "warn";

/** Small when either sex is present but below the minimum. An absent sex has no pay to reveal. */
export const isSmallGroup = (nWomen: number, nMen: number, minGroupSize: number) =>
  [nWomen, nMen].some((n) => n > 0 && n < minGroupSize);

export function disclosure(
  nWomen: number,
  nMen: number,
  settings: Pick<Settings, "smallGroupRule" | "minGroupSize">,
): Disclosure {
  if (!isSmallGroup(nWomen, nMen, settings.minGroupSize)) return "show";
  if (settings.smallGroupRule === "restrict_allowed") return "restricted";
  return settings.smallGroupRule === "no_restriction" ? "warn" : "blocked";
}

/** How many people are recorded as X, without giving away a very small number. */
export const otherGenderCount = (n: number, minGroupSize: number) => (n >= minGroupSize ? String(n) : "a small number");
