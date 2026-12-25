import type { ParsedCsv } from "./csv.ts";
import type { ColumnUse, FieldKey } from "./mapping.ts";
import type { ImportPayload } from "./validate.ts";

export type ImportOptions = Omit<ImportPayload, "rows">;

/** Copies mapped columns and nothing else. This is the only place pay data leaves the file. */
export function buildPayload(csv: ParsedCsv, uses: ColumnUse[], options: ImportOptions, codes: Map<string, string> | null): ImportPayload {
  const column = (key: FieldKey) => uses.indexOf(key);
  const variable = uses.flatMap((use, i) => (use === "variable" ? [i] : []));
  const single = ["hours", "weeklyHours", "category", "startDate", "endDate", "unpaidHours", "overtimeHours", "location", "performance", "currency"] as const;

  return {
    ...options,
    rows: csv.rows.map(({ line, cells }) => {
      const at = (key: FieldKey) => cells[column(key)] ?? "";
      const id = at("code");
      const row: ImportPayload["rows"][number] = {
        line,
        code: codes ? (codes.get(id) ?? "") : id,
        sex: at("sex"),
        jobTitle: at("jobTitle"),
        base: at("base"),
      };
      if (variable.length) row.variable = variable.map((i) => cells[i] ?? "");
      for (const key of single) if (column(key) >= 0) row[key] = at(key);
      return row;
    }),
  };
}
