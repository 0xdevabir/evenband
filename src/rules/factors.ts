/** What can be recorded as the reason for a gap. EvenBand stores the choice and does not judge it. */
export const FACTORS = [
  { key: "performance", label: "Performance" },
  { key: "skills", label: "Competence or skills" },
  { key: "seniority", label: "Seniority" },
  { key: "location", label: "Location" },
  {
    key: "market",
    label: "Market scarcity",
    notice:
      "Market scarcity should be treated with caution, according to the Commission's FAQ as reported by Ogletree. Keep evidence, such as job adverts and dates, that the shortage was real for these jobs when pay was set.",
  },
  { key: "conditions", label: "Working conditions or shifts" },
  {
    key: "agreement",
    label: "Collective agreement",
    notice: "A collective agreement is not automatically a good reason, as reported by L&E Global. Say what in the agreement leads to the difference.",
  },
  { key: "protected_pay", label: "Protected past pay" },
  { key: "other", label: "Other" },
] as const satisfies readonly { key: string; label: string; notice?: string }[];

export type FactorKey = (typeof FACTORS)[number]["key"];
export const FACTOR_KEYS = FACTORS.map((f) => f.key) as [FactorKey, ...FactorKey[]];
export const factorLabel = (key: string) => FACTORS.find((f) => f.key === key)?.label ?? key;

export const MIN_REASON = 40;

export const REPS_VIEW = {
  not_consulted: "Not consulted",
  agreed: "Agreed",
  did_not_agree: "Did not agree",
} as const;
export type RepsView = keyof typeof REPS_VIEW;

export const REPS_DISAGREE =
  "The representatives did not agree, so this category does not count as settled. Recital 43 says a joint pay assessment is also due when they do not agree with the reason.";
