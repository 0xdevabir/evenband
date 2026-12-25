import { z } from "zod";
import { INFO_REPLY_MONTHS, JOINT_ASSESSMENT_THRESHOLD_BPS, REMEDY_MONTHS } from "./directive.ts";

export const isoDate = z.iso.date("Enter a date as year-month-day.");

export const CRITERIA = ["skills", "effort", "responsibility", "conditions"] as const;
export type Criterion = (typeof CRITERIA)[number];

const weights = z
  .object({
    skills: z.number().int().min(0).max(100),
    effort: z.number().int().min(0).max(100),
    responsibility: z.number().int().min(0).max(100),
    conditions: z.number().int().min(0).max(100),
  })
  .refine((w) => w.skills + w.effort + w.responsibility + w.conditions === 100, "The four weights must add up to 100.");

export const settingsSchema = z
  .object({
    periodStart: isoDate.default("2026-01-01"),
    periodEnd: isoDate.default("2026-12-31"),
    /** Null when the Directive sets no reporting duty for this headcount. */
    firstReportDate: isoDate.nullable().default(null),
    frequencyYears: z.number().int().min(1).max(10).nullable().default(null),
    flagThresholdBps: z.number().int().min(50).max(2000).default(JOINT_ASSESSMENT_THRESHOLD_BPS),
    flagBasis: z.enum(["total", "any"]).default("total"),
    flagDirection: z.enum(["either", "women_lower"]).default("either"),
    remedyMonths: z.number().int().min(1).max(24).default(REMEDY_MONTHS),
    infoReply: z
      .object({ value: z.number().int().min(1).max(180), unit: z.enum(["months", "days"]) })
      .refine((r) => r.unit === "days" || r.value <= 6, "Enter 6 months or less.")
      .default({ value: INFO_REPLY_MONTHS, unit: "months" }),
    headlinePay: z.enum(["hourly", "annual"]).default("hourly"),
    hoursBasis: z.enum(["contractual", "contractual_plus_overtime"]).default("contractual"),
    variableBase: z.enum(["all", "recipients"]).default("all"),
    quartileTies: z.enum(["proportional", "worker_id"]).default("proportional"),
    smallGroupRule: z.enum(["unknown", "restrict_allowed", "no_restriction"]).default("unknown"),
    minGroupSize: z.number().int().min(2).max(20).default(5),
    criteriaWeights: weights.default({ skills: 25, effort: 25, responsibility: 25, conditions: 25 }),
    weightsReason: z.string().max(1000).default(""),
    bandWidth: z.number().int().min(20).max(200).default(50),
    retentionDays: z.number().int().min(30).max(1825).default(365),
  })
  .refine((s) => s.periodEnd >= s.periodStart, { path: ["periodEnd"], message: "The period must end on or after its start." });

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings = (): Settings => settingsSchema.parse({});
