import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db/client";
import { addDays, localToday } from "@/engine/dates";
import { countryName } from "@/rules/countries";
import { describeSettings } from "@/rules/describe";
import { isoDate, settingsSchema, type Settings } from "@/rules/settings";
import { audit } from "./audit";
import { companyInput, listDatasets, scheduleFor, type Company, type Dataset } from "./companies";

const whole = (min: number, max: number, unit: string) => {
  const message = `Enter a whole number of ${unit} from ${min} to ${max}.`;
  return z.string().trim().regex(/^\d{1,6}$/, message).transform(Number).refine((n) => n >= min && n <= max, message);
};
const blankAsNull = <T extends z.ZodType>(inner: T) => z.union([z.literal("").transform(() => null), inner]);
const THRESHOLD = "Enter a percentage from 0.5 to 20, with at most two decimals.";

/** "5" or "4,25" to hundredths of a percent, without going through a floating-point number. */
const percentToBps = z
  .string()
  .trim()
  .regex(/^\d{1,2}([.,]\d{1,2})?$/, THRESHOLD)
  .transform((text) => {
    const [units, decimals = ""] = text.split(/[.,]/);
    return Number(units) * 100 + Number(decimals.padEnd(2, "0"));
  })
  .refine((bps) => bps >= 50 && bps <= 2000, THRESHOLD);

/** The settings form as the browser sends it: every value is text. Weights and band width live on the Group page. */
export const settingsInput = companyInput
  .extend({
    periodStart: isoDate,
    periodEnd: isoDate,
    firstReportDate: blankAsNull(isoDate),
    frequencyYears: blankAsNull(whole(1, 10, "years")),
    flagThreshold: percentToBps,
    flagBasis: settingsSchema.shape.flagBasis.unwrap(),
    flagDirection: settingsSchema.shape.flagDirection.unwrap(),
    remedyMonths: whole(1, 24, "months"),
    infoReplyValue: whole(1, 180, "months or days"),
    infoReplyUnit: z.enum(["months", "days"]),
    headlinePay: settingsSchema.shape.headlinePay.unwrap(),
    hoursBasis: settingsSchema.shape.hoursBasis.unwrap(),
    variableBase: settingsSchema.shape.variableBase.unwrap(),
    quartileTies: settingsSchema.shape.quartileTies.unwrap(),
    smallGroupRule: settingsSchema.shape.smallGroupRule.unwrap(),
    minGroupSize: whole(2, 20, "people"),
    retentionDays: whole(30, 1825, "days"),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.periodEnd < v.periodStart) issue("periodEnd", "The period must end on or after its start.");
    if (v.firstReportDate && !v.frequencyYears) issue("frequencyYears", "Enter how many years lie between reports, or clear the date too.");
    if (!v.firstReportDate && v.frequencyYears) issue("firstReportDate", "Enter the date of the first report, or clear the years too.");
    if (v.infoReplyUnit === "months" && v.infoReplyValue > 6) issue("infoReplyValue", "Enter 6 months or less, or switch to days.");
  });

export type SettingsInput = z.infer<typeof settingsInput>;
export type SaveResult = { ok: true; changed: number; scheduleMoved: boolean } | { ok: false; field: string; error: string };

/** The day a file's rows go, counted from the day it was imported. */
const deleteDate = (dataset: Dataset, days: number) => addDays(localToday(new Date(dataset.createdAt)), days);

export function updateCompany(company: Company, userId: string, input: SettingsInput): SaveResult {
  const { name, country, headcount, flagThreshold, infoReplyValue, infoReplyUnit, ...plain } = input;
  const old = company.settings;
  const change: Partial<Settings> = { ...plain, flagThresholdBps: flagThreshold, infoReply: { value: infoReplyValue, unit: infoReplyUnit } };

  // A new headcount moves the dates only while they still are the Directive's own dates.
  const before = scheduleFor(company.headcount);
  const wasDefault = old.firstReportDate === before.firstReportDate && old.frequencyYears === before.frequencyYears;
  const untouched = input.firstReportDate === old.firstReportDate && input.frequencyYears === old.frequencyYears;
  const next = scheduleFor(headcount);
  const scheduleMoved = headcount !== company.headcount && wasDefault && untouched && next.firstReportDate !== before.firstReportDate;
  if (headcount !== company.headcount && wasDefault && untouched) Object.assign(change, next);

  const settings = settingsSchema.parse({ ...old, ...change });
  const kept = settings.retentionDays === old.retentionDays ? [] : listDatasets(company.id).filter((d) => !d.rowsDeletedAt && !d.isSample);
  const today = localToday();
  const tooOld = kept.filter((d) => deleteDate(d, settings.retentionDays) <= today);
  if (tooOld.length) {
    return {
      ok: false,
      field: "retentionDays",
      error: `This would delete the pay rows of ${tooOld.map((d) => d.label).join(", ")} straight away. Delete those rows below first, then lower the number.`,
    };
  }

  const oldLines = new Map(describeSettings(old).map((l) => [l.key, l.value]));
  const changes = describeSettings(settings)
    .filter((l) => oldLines.get(l.key) !== l.value)
    .map((l) => `${l.label}: ${oldLines.get(l.key)} changed to ${l.value}`);
  if (name !== company.name) changes.push("Company name changed");
  if (country !== company.country) changes.push(`Country: ${countryName(company.country)} changed to ${countryName(country)}`);
  if (headcount !== company.headcount) changes.push(`Number of workers: ${company.headcount} changed to ${headcount}`);

  getDb().transaction((tx) => {
    tx.update(schema.companies).set({ name, country, headcount, settings }).where(eq(schema.companies.id, company.id)).run();
    for (const d of kept) tx.update(schema.datasets).set({ deleteRowsAfter: deleteDate(d, settings.retentionDays) }).where(eq(schema.datasets.id, d.id)).run();
    for (const detail of changes) audit(company.id, userId, "settings", detail);
  });
  return { ok: true, changed: changes.length, scheduleMoved };
}
