import Papa from "papaparse";

export interface ParsedCsv {
  delimiter: string;
  headers: string[];
  /** `line` is the row number a spreadsheet shows: the header is row 1. */
  rows: { line: number; cells: string[] }[];
}

const DELIMITERS = [",", ";", "\t"];

/** The delimiter that appears most in the header line, outside quotes. */
export function sniffDelimiter(text: string): string {
  const header = (text.split(/\r?\n/).find((line) => line.trim()) ?? "").replace(/"(?:[^"]|"")*"/g, "");
  const count = (d: string) => header.split(d).length - 1;
  return DELIMITERS.reduce((best, d) => (count(d) > count(best) ? d : best), DELIMITERS[0]!);
}

export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = sniffDelimiter(text);
  const { data } = Papa.parse<string[]>(text, { delimiter });
  const lines = data
    .map((cells, i) => ({ line: i + 1, cells: cells.map((c) => c.trim()) }))
    .filter(({ cells }) => cells.some(Boolean));
  const headerRow = lines.shift()?.cells ?? [];
  // Trailing empty columns are common in spreadsheet exports.
  let width = headerRow.length;
  while (width > 0 && !headerRow[width - 1] && lines.every((l) => !l.cells[width - 1])) width--;
  const headers = headerRow.slice(0, width).map((h, i) => h || `Column ${i + 1}`);
  return { delimiter, headers, rows: lines };
}

/** Text that a spreadsheet could run as a formula gets a leading apostrophe. Numbers are left alone. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",;\n\r\t]/.test(safe) || safe !== safe.trim() ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (rows: (string | number | null)[][]) => `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
