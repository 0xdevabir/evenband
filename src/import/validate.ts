import { z } from "zod";
import { contractedHours, paidHours } from "../engine/hours.ts";
import { hourlyTicks } from "../engine/money.ts";
import { median } from "../engine/stats.ts";
import type { Sex } from "../engine/types.ts";
import { isoDate } from "../rules/settings.ts";
import { fieldLabel, type FieldKey } from "./mapping.ts";
import { parseDate, parseNumber } from "./numbers.ts";

export const MAX_ROWS = 5_000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** A leap year of round-the-clock work. */
const MAX_HOURS_H = 878_400;

const cell = z.string().max(200);
const optional = cell.optional();

/** What the browser sends: mapped columns only, still as text, so the server can check it all again. */
export const importSchema = z.strictObject({
  label: z.string().trim().min(1, "Name this import.").max(80),
  periodStart: isoDate,
  periodEnd: isoDate,
  currency: z.string().regex(/^[A-Z]{3}$/, "Enter a three-letter currency code, for example EUR."),
  categoryNote: z.string().trim().max(1000).default(""),
  numberFormat: z.enum(["dot", "comma"]),
  dateFormat: z.enum(["iso", "dmy", "mdy"]),
  genderMap: z.record(cell, z.enum(["F", "M", "X"])),
  rows: z
    .array(
      z.strictObject({
        line: z.number().int().positive(),
        code: cell,
        sex: cell,
        jobTitle: cell,
        base: cell,
        variable: z.array(cell).max(20).optional(),
        hours: optional,
        weeklyHours: optional,
        category: optional,
        startDate: optional,
        endDate: optional,
        unpaidHours: optional,
        overtimeHours: optional,
        location: optional,
        performance: optional,
        currency: optional,
      }),
    )
    .min(1, "The file has no workers in it.")
    .max(MAX_ROWS, `Import ${MAX_ROWS.toLocaleString("en-GB")} workers or fewer at a time.`),
});

export type ImportPayload = z.infer<typeof importSchema>;

/** Never holds a pay value or a worker ID: these messages can end up in downloads and screenshots. */
export interface Issue {
  line: number | null;
  column: string;
  problem: string;
  fix: string;
}

export interface CleanWorker {
  code: string;
  sex: Sex;
  jobTitle: string;
  category: string | null;
  baseCents: number;
  varCents: number;
  weeklyHoursH: number | null;
  hoursGivenH: number | null;
  unpaidH: number;
  overtimeH: number;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  performance: string | null;
}

export interface ImportCheck {
  errors: Issue[];
  warnings: Issue[];
  workers: CleanWorker[];
  categorySource: "file" | "scored";
  summary: { women: number; men: number; other: number; jobs: number; noPaidHours: number; medianHourlyTicks: number | null };
}

const SYMBOLS: Record<string, string> = { "€": "EUR", "£": "GBP", $: "USD", "zł": "PLN", "Kč": "CZK" };
const tidy = (text: string | undefined) => (text ?? "").trim().replace(/\s+/g, " ");

/** The only copy of the import rules. The browser runs it for quick feedback, the server runs it again. */
export function validateImport(payload: ImportPayload): ImportCheck {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const workers: CleanWorker[] = [];
  const lineOf = new Map<string, number>();
  const hourly: { line: number; ticks: number }[] = [];
  const jobLines = new Map<string, number[]>();
  const currencies = new Set<string>();
  const hasCategory = payload.rows.some((r) => tidy(r.category));
  let noPaidHours = 0;

  if (payload.periodEnd < payload.periodStart) {
    errors.push({ line: null, column: "Reference period", problem: "The period ends before it starts.", fix: "Check both dates." });
    return { errors, warnings, workers, categorySource: "scored", summary: { women: 0, men: 0, other: 0, jobs: 0, noPaidHours: 0, medianHourlyTicks: null } };
  }

  for (const row of payload.rows) {
    const before = errors.length;
    const fail = (key: FieldKey, problem: string, fix: string) => errors.push({ line: row.line, column: fieldLabel(key), problem, fix });
    const warn = (key: FieldKey, problem: string, fix: string) => warnings.push({ line: row.line, column: fieldLabel(key), problem, fix });

    const number = (key: FieldKey, text: string | undefined): number | null => {
      if (!tidy(text)) return null;
      const parsed = parseNumber(tidy(text), payload.numberFormat);
      if (!parsed.ok) {
        fail(key, "This is not a number in the format you chose.", "Correct the value, or choose the other number format.");
        return NaN;
      }
      if (parsed.unclear) {
        warn(key, "Three digits after the decimal sign could be thousands.", "If so, choose the other number format.");
      }
      return parsed.hundredths;
    };
    const notNegative = (key: FieldKey, value: number | null) => {
      if (value !== null && value < 0) fail(key, "The value is below zero.", "Enter zero or more.");
      return value ?? 0;
    };
    const date = (key: "startDate" | "endDate"): string | null => {
      if (!tidy(row[key])) return null;
      const iso = parseDate(tidy(row[key]), payload.dateFormat);
      if (!iso) fail(key, "This is not a date in the format you chose.", "Correct the value, or choose the other date format.");
      return iso;
    };

    const code = tidy(row.code);
    if (!code) fail("code", "The worker ID is missing.", "Give every row an ID.");
    else if (lineOf.has(code)) fail("code", `The same ID is used in row ${lineOf.get(code)}.`, "Keep one row per person, with pay added up for the period.");
    else lineOf.set(code, row.line);

    const sex = Object.hasOwn(payload.genderMap, tidy(row.sex)) ? payload.genderMap[tidy(row.sex)] : undefined;
    if (!sex) {
      fail("sex", tidy(row.sex) ? `The value "${tidy(row.sex)}" has no meaning yet.` : "Gender is empty.", "Say what this value means in the gender list.");
    }

    const jobTitle = tidy(row.jobTitle);
    if (!jobTitle) fail("jobTitle", "The job title is missing.", "Every person needs a job title.");

    const category = tidy(row.category) || null;
    if (hasCategory && !category) fail("category", "The category is empty here but filled in for other rows.", "Fill it in, or do not use the category column.");

    const base = number("base", row.base);
    if (base === null) fail("base", "Basic pay is missing.", "Enter gross basic pay for the period.");
    else if (base < 0) fail("base", "Basic pay is below zero.", "Enter gross basic pay for the period.");

    const variable = (row.variable ?? []).reduce((sum, text) => sum + (number("variable", text) ?? 0), 0);
    if (variable < 0) fail("variable", "Variable pay adds up to less than zero.", "Check for corrections from an earlier period.");

    const startDate = date("startDate");
    const endDate = date("endDate");
    if (startDate && endDate && endDate < startDate) fail("endDate", "The end date is before the start date.", "Check both dates.");

    const weekly = number("weeklyHours", row.weeklyHours);
    const given = number("hours", row.hours);
    const input = {
      weeklyHoursH: weekly === null || weekly <= 0 ? null : weekly,
      hoursGivenH: given,
      unpaidH: notNegative("unpaidHours", number("unpaidHours", row.unpaidHours)),
      overtimeH: notNegative("overtimeHours", number("overtimeHours", row.overtimeHours)),
      startDate,
      endDate,
    };
    if (weekly !== null && weekly > 6_000) warn("weeklyHours", "More than 60 hours a week.", "Check that this is hours per week.");

    let hours = 0;
    if (errors.length === before) {
      hours = contractedHours(input, payload);
      const column: FieldKey = given !== null ? "hours" : "weeklyHours";
      if (hours <= 0) {
        const outside = given === null && input.weeklyHoursH !== null;
        fail(
          outside ? "startDate" : column,
          outside ? "This person was not employed in the reference period." : "Hours are missing or zero.",
          outside ? "Remove the row, or check the dates and the period." : "Enter hours for the period, or contracted hours per week.",
        );
      } else if (hours > MAX_HOURS_H) {
        fail(column, "More hours than there are in a year (8,784).", "Check that this is hours, not minutes.");
      }
    }
    if (tidy(row.currency)) currencies.add(SYMBOLS[tidy(row.currency)] ?? tidy(row.currency).toUpperCase());
    if (errors.length > before) continue;

    const paid = paidHours(input, payload, "contractual");
    if (paid > 0) hourly.push({ line: row.line, ticks: hourlyTicks(base! + variable, paid) });
    else {
      noPaidHours++;
      warn("unpaidHours", "Unpaid absence covers all the hours.", "Nothing to fix if that is right. This person is left out of the pay measures and counted in the report.");
    }
    jobLines.set(jobTitle, [...(jobLines.get(jobTitle) ?? []), row.line]);
    workers.push({
      code, sex: sex!, jobTitle, category, baseCents: base!, varCents: variable, ...input,
      location: tidy(row.location) || null,
      performance: tidy(row.performance) || null,
    });
  }

  if (currencies.size > 1 || (currencies.size === 1 && !currencies.has(payload.currency))) {
    errors.push({
      line: null,
      column: fieldLabel("currency"),
      problem: currencies.size > 1 ? `The file has more than one currency (${[...currencies].sort().join(", ")}).` : `The file says ${[...currencies][0]}, but you chose ${payload.currency}.`,
      fix: currencies.size > 1 ? "Convert the pay to one currency before you import." : "Choose the currency that is in the file.",
    });
  }

  const middle = hourly.length ? median(hourly.map((h) => h.ticks)) : null;
  const medianTicks = middle ? Number(middle.sum) / middle.n : null;
  if (medianTicks !== null) {
    for (const h of hourly) {
      if (h.ticks * 5 < medianTicks) {
        warnings.push({ line: h.line, column: fieldLabel("base"), problem: "Hourly pay is less than a fifth of the median.", fix: "Check pay and hours for this row." });
      } else if (h.ticks > medianTicks * 5) {
        warnings.push({ line: h.line, column: fieldLabel("base"), problem: "Hourly pay is more than five times the median.", fix: "Check pay and hours for this row." });
      }
    }
  }
  for (const [title, lines] of jobLines) {
    if (lines.length === 1) {
      warnings.push({ line: lines[0]!, column: fieldLabel("jobTitle"), problem: `Only one person has the job title "${title}".`, fix: "Check the spelling. Nothing to fix if that is right." });
    }
  }
  const byLine = (a: Issue, b: Issue) => (a.line ?? 0) - (b.line ?? 0);
  const count = (sex: Sex) => workers.filter((w) => w.sex === sex).length;
  return {
    errors: errors.sort(byLine),
    warnings: warnings.sort(byLine),
    workers,
    categorySource: hasCategory ? "file" : "scored",
    summary: { women: count("F"), men: count("M"), other: count("X"), jobs: jobLines.size, noPaidHours, medianHourlyTicks: medianTicks },
  };
}
