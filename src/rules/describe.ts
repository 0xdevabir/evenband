import { formatDate, plural } from "../components/format.ts";
import { againstDirective } from "./limits.ts";
import type { Settings } from "./settings.ts";

export type SettingStatus = "directive" | "looser" | "stricter" | "national" | "unconfirmed" | "product";
export const STATUS_LABEL: Record<SettingStatus, string> = {
  directive: "Directive value",
  looser: "Looser than the Directive",
  stricter: "Stricter than the Directive",
  national: "Depends on national law",
  unconfirmed: "Not confirmed: EvenBand's default reading",
  product: "EvenBand choice",
};

export const HOURS_BASIS = {
  contractual: "Contracted hours, less unpaid absence",
  contractual_plus_overtime: "Contracted hours plus paid overtime, less unpaid absence",
} as const;
export const VARIABLE_BASE = {
  all: "Everyone, counting 0 for people who got none",
  recipients: "Only people who received variable pay",
} as const;
export const QUARTILE_TIES = {
  proportional: "People on the same pay are split across the line in proportion",
  worker_id: "People on the same pay are split by worker code",
} as const;
export const FLAG_BASIS = { total: "Total pay", any: "Total, basic or variable pay" } as const;
export const FLAG_DIRECTION = { either: "Women or men paid less", women_lower: "Only when women are paid less" } as const;
export const SMALL_GROUP_RULE = {
  unknown: "Not chosen yet",
  restrict_allowed: "National law lets us restrict small groups",
  no_restriction: "National law does not let us restrict small groups",
} as const;
export const HEADLINE_PAY = { hourly: "Hourly pay", annual: "Pay in the period" } as const;

export interface SettingLine {
  key: keyof Settings;
  label: string;
  value: string;
  status: SettingStatus;
}

export const percentFromBps = (bps: number) => `${bps / 100}%`;

/** Every rule setting in words, with where it comes from. Printed in each report. */
export function describeSettings(s: Settings): SettingLine[] {
  const w = s.criteriaWeights;
  return [
    { key: "periodStart", label: "Reference period", value: `${formatDate(s.periodStart)} to ${formatDate(s.periodEnd)}`, status: "national" },
    {
      key: "firstReportDate",
      label: "Reporting dates",
      value: s.firstReportDate ? `First report by ${formatDate(s.firstReportDate)}, then every ${s.frequencyYears === 1 ? "year" : `${s.frequencyYears} years`}` : "No reporting duty set",
      status: "national",
    },
    { key: "flagThresholdBps", label: "Flag a category at", value: `${percentFromBps(s.flagThresholdBps)} or more`, status: againstDirective(s, "flagThresholdBps") },
    { key: "flagBasis", label: "Pay tested against the flag", value: FLAG_BASIS[s.flagBasis], status: "unconfirmed" },
    { key: "flagDirection", label: "Direction of the flag", value: FLAG_DIRECTION[s.flagDirection], status: "unconfirmed" },
    { key: "remedyMonths", label: "Time to remedy after the report", value: plural(s.remedyMonths, "month"), status: againstDirective(s, "remedyMonths") },
    { key: "infoReply", label: "Time to answer a worker's request", value: plural(s.infoReply.value, s.infoReply.unit === "months" ? "month" : "day"), status: againstDirective(s, "infoReply") },
    { key: "headlinePay", label: "Headline figure for (a) to (d)", value: HEADLINE_PAY[s.headlinePay], status: "unconfirmed" },
    { key: "hoursBasis", label: "Hours used for hourly pay", value: HOURS_BASIS[s.hoursBasis], status: "unconfirmed" },
    { key: "variableBase", label: "Who counts in variable pay", value: VARIABLE_BASE[s.variableBase], status: "unconfirmed" },
    { key: "quartileTies", label: "Equal pay on a quarter boundary", value: QUARTILE_TIES[s.quartileTies], status: "unconfirmed" },
    { key: "smallGroupRule", label: "Small-group rule", value: SMALL_GROUP_RULE[s.smallGroupRule], status: "national" },
    { key: "minGroupSize", label: "Smallest group shown, for each sex", value: `${s.minGroupSize} people`, status: "unconfirmed" },
    {
      key: "criteriaWeights",
      label: "Job scoring weights",
      value: `Skills ${w.skills}, effort ${w.effort}, responsibility ${w.responsibility}, working conditions ${w.conditions}`,
      status: "unconfirmed",
    },
    { key: "bandWidth", label: "Band width", value: `${s.bandWidth} points`, status: "unconfirmed" },
    { key: "retentionDays", label: "Pay rows deleted after", value: `${s.retentionDays} days`, status: "product" },
  ];
}
