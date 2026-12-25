import { isIsoDate } from "../engine/dates.ts";

/** dot: 1,234.56. comma: 1.234,56 or 1 234,56. */
export type NumberFormat = "dot" | "comma";
export type DateFormat = "iso" | "dmy" | "mdy";

/** Drops currency signs, spaces and apostrophes used between groups of three digits. */
const clean = (text: string) =>
  text
    .replace(/[€$£]|^[A-Za-z]{3}\s|\s[A-Za-z]{3}$|\s?(?:zł|Kč|lei|kr\.?|Ft)$/g, "")
    .trim()
    .replace(/(\d)[\s'’](?=\d{3}(?:\D|$))/g, "$1");

/** What one value says about the format. `unclear` is a value like 1.234 that reads both ways. */
function evidence(text: string): NumberFormat | "unclear" | null {
  const value = clean(text).replace(/^-/, "");
  const dots = value.split(".").length - 1;
  const commas = value.split(",").length - 1;
  if (dots && commas) return value.lastIndexOf(".") > value.lastIndexOf(",") ? "dot" : "comma";
  if (dots > 1) return "comma";
  if (commas > 1) return "dot";
  if (!dots && !commas) return null;
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(value)) return "unclear";
  return dots ? "dot" : "comma";
}

export interface DetectedNumbers {
  /** Null when the file does not settle it, so the user has to choose. */
  format: NumberFormat | null;
  reason: "clear" | "no_separators" | "unclear" | "mixed";
}

export function detectNumberFormat(values: string[]): DetectedNumbers {
  const seen = new Set(values.map(evidence));
  if (seen.has("dot") && seen.has("comma")) return { format: null, reason: "mixed" };
  if (seen.has("dot")) return { format: "dot", reason: "clear" };
  if (seen.has("comma")) return { format: "comma", reason: "clear" };
  if (seen.has("unclear")) return { format: null, reason: "unclear" };
  return { format: "dot", reason: "no_separators" };
}

export type ParsedNumber = { ok: true; hundredths: number; unclear: boolean } | { ok: false };

/** Reads a number as whole hundredths, rounded half up. Grouping has to be in threes. */
export function parseNumber(text: string, format: NumberFormat): ParsedNumber {
  const value = clean(text);
  const [group, decimal] = format === "dot" ? [",", "\\."] : ["\\.", ","];
  const match = new RegExp(`^(-?)(\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:${decimal}(\\d+))?$`).exec(value);
  if (!match) return { ok: false };
  const whole = match[2]!.replace(/\D/g, "");
  const fraction = match[3] ?? "";
  if (whole.length > 12) return { ok: false };
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2)) + (Number(fraction[2] ?? 0) >= 5 ? 1 : 0);
  return { ok: true, hundredths: match[1] && hundredths ? -hundredths : hundredths, unclear: /^\d{1,3}$/.test(whole) && fraction.length === 3 };
}

const DATE = /^(\d{1,4})[./-]\s?(\d{1,2})[./-]\s?(\d{1,4})(?:[ T].*)?$/;

export function detectDateFormat(values: string[]): { format: DateFormat | null } {
  let unclear = false;
  let found: DateFormat | null = null;
  for (const value of values) {
    const match = DATE.exec(value.trim());
    if (!match) continue;
    let one: DateFormat | null = null;
    if (match[1]!.length === 4) one = "iso";
    else if (Number(match[1]) > 12 || value.includes(".")) one = "dmy";
    else if (Number(match[2]) > 12) one = "mdy";
    if (!one) unclear = true;
    else if (found && found !== one) return { format: null };
    else found = one;
  }
  return { format: found ?? (unclear ? null : "iso") };
}

/** Returns YYYY-MM-DD, or null when the text is not a real date in this format. */
export function parseDate(text: string, format: DateFormat): string | null {
  const match = DATE.exec(text.trim());
  if (!match) return null;
  const [, a, b, c] = match as unknown as [string, string, string, string];
  const [year, month, day] = format === "iso" ? [a, b, c] : format === "dmy" ? [c, b, a] : [c, a, b];
  if (year.length !== 4) return null;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isIsoDate(iso) ? iso : null;
}
