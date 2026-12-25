import { describe, expect, test } from "vitest";
import { assignCodes, keyFile } from "@/import/codes";
import { csvCell, parseCsv, sniffDelimiter, toCsv } from "@/import/csv";
import { isPersonal, missingFields, suggestMapping } from "@/import/mapping";
import { detectDateFormat, detectNumberFormat, parseDate, parseNumber } from "@/import/numbers";
import { buildPayload, type ImportOptions } from "@/import/payload";
import { importSchema, validateImport, type ImportPayload } from "@/import/validate";

const options: ImportOptions = {
  label: "2026", periodStart: "2026-01-01", periodEnd: "2026-12-31", currency: "EUR", categoryNote: "",
  numberFormat: "dot", dateFormat: "iso", genderMap: { F: "F", M: "M" },
};
type Row = ImportPayload["rows"][number];
const row = (over: Partial<Row> = {}): Row => ({ line: 2, code: "W-0001", sex: "F", jobTitle: "Clerk", base: "20000", hours: "2000", ...over });
const check = (rows: Partial<Row>[], over: Partial<ImportOptions> = {}) =>
  validateImport({ ...options, ...over, rows: rows.map((r, i) => row({ line: i + 2, code: `W-${i + 1}`, ...r })) });
const problems = (over: Partial<Row>, opts?: Partial<ImportOptions>) => check([over], opts).errors.map((e) => `${e.column}: ${e.problem}`).join("\n");

describe("reading the file", () => {
  test("comma, semicolon and tab, with or without a byte order mark", () => {
    for (const d of [",", ";", "\t"]) {
      for (const bom of ["", "\uFEFF"]) {
        const csv = parseCsv(`${bom}id${d}pay\r\n1${d}"2${d}5"\r\n\r\n3${d}4\r\n`);
        expect(csv).toEqual({ delimiter: d, headers: ["id", "pay"], rows: [{ line: 2, cells: ["1", `2${d}5`] }, { line: 4, cells: ["3", "4"] }] });
      }
    }
    expect(sniffDelimiter('"a,b,c";d;e')).toBe(";");
  });

  test("spreadsheet formulas are neutralised and quotes escaped", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell('say "hi", now')).toBe('"say ""hi"", now"');
    expect(csvCell(-5)).toBe("-5");
    expect(toCsv([["a", 1]])).toBe("\uFEFFa,1\r\n");
  });
});

describe("numbers and dates", () => {
  test.each([
    ["1,234.56", "dot", 123456], ["1.234,56", "comma", 123456], ["1 234,56", "comma", 123456], ["1\u00a0234,56", "comma", 123456],
    ["1'234.56", "dot", 123456], ["€ 1,234.5", "dot", 123450], ["1 234,56 Kč", "comma", 123456], ["-12", "dot", -1200], ["0.005", "dot", 1],
  ] as const)("%s in %s format", (text, format, hundredths) => {
    expect(parseNumber(text, format)).toMatchObject({ ok: true, hundredths });
  });

  test.each([["1.234,56", "dot"], ["12,34", "dot"], ["1,23,456", "dot"], ["abc", "dot"], ["1e5", "dot"], ["1.2.3", "comma"]] as const)(
    "%s is refused in %s format",
    (text, format) => expect(parseNumber(text, format)).toEqual({ ok: false }),
  );

  test("detection never guesses an ambiguous file", () => {
    expect(detectNumberFormat(["1,234", "5,678"])).toEqual({ format: null, reason: "unclear" });
    expect(detectNumberFormat(["1.234"])).toEqual({ format: null, reason: "unclear" });
    expect(detectNumberFormat(["1,234.50", "1.234,50"])).toEqual({ format: null, reason: "mixed" });
    expect(detectNumberFormat(["1.234", "12,5"]).format).toBe("comma");
    expect(detectNumberFormat(["1,234", "12.5"]).format).toBe("dot");
    expect(detectNumberFormat(["1.234.567"]).format).toBe("comma");
    expect(detectNumberFormat(["1200", ""])).toEqual({ format: "dot", reason: "no_separators" });
  });

  test("dates", () => {
    expect(parseDate("2026-02-28", "iso")).toBe("2026-02-28");
    expect(parseDate("1.7.2026", "dmy")).toBe("2026-07-01");
    expect(parseDate("7/1/2026", "mdy")).toBe("2026-07-01");
    expect(parseDate("30.02.2026", "dmy")).toBeNull();
    expect(parseDate("2026-01-01", "dmy")).toBeNull();
    expect(detectDateFormat(["01/02/2026"]).format).toBeNull();
    expect(detectDateFormat(["01/02/2026", "13/02/2026"]).format).toBe("dmy");
    expect(detectDateFormat(["01/02/2026", "02/13/2026"]).format).toBe("mdy");
  });
});

describe("columns", () => {
  test("personal columns are blocked by header or by content", () => {
    const personal = ["Name", "First name", "firstName", "Surname", "E-mail", "Date of birth", "IBAN", "Address", "Priezvisko", "Nachname", "National insurance number", "Tax ID", "Bank account", "Employee name"];
    expect(personal.filter((h) => !isPersonal(h))).toEqual([]);
    const fine = ["Job title", "Job name", "Position name", "Gender", "Basic pay", "Location", "Site name", "Housing allowance", "Nationality allowance"];
    expect(fine.filter((h) => isPersonal(h))).toEqual([]);
    expect(isPersonal("contact", ["ana@example.eu", "bea@example.eu"])).toBe(true);
    expect(isPersonal("ref", ["DE89370400440532013000"])).toBe(true);
  });

  test("headers are suggested, once each, with several variable columns allowed", () => {
    expect(suggestMapping(["Employee ID", "Gender", "jobTitle", "Basic pay", "Bonus", "Shift allowance", "Weekly hours", "Overtime hours", "Name", "Notes"])).toEqual([
      "code", "sex", "jobTitle", "base", "variable", "variable", "weeklyHours", "overtimeHours", "blocked", "skip",
    ]);
    expect(missingFields(["code", "sex", "jobTitle", "base"])).toEqual(["Hours in the period or Weekly hours"]);
  });
});

test("the request body holds only mapped fields", () => {
  const csv = parseCsv("Employee ID,Name,Email,Gender,Job title,Basic pay,Hours,Notes\nE77,Ana Nowak,ana@example.eu,F,Clerk,20000,2000,on leave in May\n");
  const uses = suggestMapping(csv.headers);
  const codes = assignCodes(csv.rows.map((r) => r.cells[0]!));
  const body = JSON.stringify(buildPayload(csv, uses, options, codes));
  for (const secret of ["E77", "Ana", "Nowak", "example.eu", "leave", "Notes", "Email"]) expect(body).not.toContain(secret);
  expect(JSON.parse(body).rows).toEqual([{ line: 2, code: "W-0001", sex: "F", jobTitle: "Clerk", base: "20000", hours: "2000" }]);
  expect(keyFile(codes)).toContain("W-0001,E77");
  expect(importSchema.safeParse({ ...JSON.parse(body), rows: [{ ...row(), name: "Ana" }] }).success).toBe(false);
});

describe("problems that block the import", () => {
  test("duplicate IDs, still caught after IDs become codes", () => {
    expect(check([{ code: "A" }, { code: "A" }]).errors).toMatchObject([{ line: 3, column: "Worker ID", problem: "The same ID is used in row 2." }]);
    expect(assignCodes(["x", "y", "x"]).size).toBe(2);
  });

  test.each<[string, Partial<Row>, RegExp]>([
    ["no hours", { hours: "" }, /Hours are missing or zero/],
    ["zero hours", { hours: "0" }, /Hours are missing or zero/],
    ["zero weekly hours", { hours: undefined, weeklyHours: "0" }, /Hours are missing or zero/],
    ["over 8,784 hours", { hours: "8784.01" }, /More hours than there are in a year/],
    ["missing pay", { base: "" }, /Basic pay is missing/],
    ["negative pay", { base: "-1" }, /below zero/],
    ["unmapped gender", { sex: "Ž" }, /"Ž" has no meaning yet/],
    ["a gender value that is an object property", { sex: "constructor" }, /has no meaning yet/],
    ["end before start", { startDate: "2026-05-01", endDate: "2026-04-30" }, /end date is before/],
    ["not a number", { base: "1.234,56" }, /not a number/],
    ["not a date", { startDate: "2026-02-30" }, /not a date/],
    ["not employed in the period", { hours: undefined, weeklyHours: "40", startDate: "2027-01-01" }, /not employed/],
    ["no job title", { jobTitle: " " }, /job title is missing/],
    ["negative variable pay", { variable: ["10", "-20"] }, /less than zero/],
  ])("%s", (_, over, expected) => expect(problems(over)).toMatch(expected));

  test("exactly 8,784 hours is allowed", () => expect(problems({ hours: "8784" })).toBe(""));
  test("more than one currency, or one that differs from the choice", () => {
    expect(check([{ currency: "EUR" }, { currency: "CZK" }]).errors[0]?.problem).toMatch(/more than one currency \(CZK, EUR\)/);
    expect(problems({ currency: "PLN" })).toMatch(/says PLN, but you chose EUR/);
    expect(problems({ currency: "€" })).toBe("");
  });
  test("a category column that is only partly filled in", () => {
    expect(check([{ category: "A" }, { category: "" }]).errors[0]?.column).toBe("Category of equal work");
  });
  test("messages never repeat pay or worker IDs", () => {
    const text = JSON.stringify(check([{ code: "SECRET", base: "98765x" }, { code: "SECRET", base: "-98765" }]).errors);
    expect(text).not.toMatch(/SECRET|98765/);
  });
});

describe("warnings", () => {
  const warned = (rows: Partial<Row>[]) => check(rows).warnings.map((w) => `${w.line} ${w.problem}`).join("\n");
  test("hourly pay outside a fifth to five times the median; the limits themselves are fine", () => {
    const base = ["1000", "10000", "10000", "10000", "100000", "1999", "50001"].map((b) => ({ base: b, hours: "1000" }));
    expect(warned(base)).toMatch(/2 Hourly pay is less than a fifth/);
    expect(warned(base)).toMatch(/6 Hourly pay is more than five/);
    const edge = ["2000", "10000", "10000", "10000", "50000"].map((b) => ({ base: b, hours: "1000" }));
    expect(warned(edge)).toBe("");
  });
  test("weekly hours over 60, one-person job titles, thousands read as decimals", () => {
    expect(warned([{ hours: undefined, weeklyHours: "60.5" }, { hours: undefined, weeklyHours: "60" }])).toBe("2 More than 60 hours a week.");
    expect(warned([{ jobTitle: "Clerk" }, { jobTitle: "Clerk" }, { jobTitle: "clerc" }])).toMatch(/4 Only one person has the job title "clerc"/);
    expect(warned([{ base: "1.234" }])).toMatch(/could be thousands/);
  });
  test("absence that covers all hours is an exclusion, not an error", () => {
    const r = check([{ unpaidHours: "2000" }, {}]);
    expect(r.errors).toEqual([]);
    expect(r.summary).toMatchObject({ women: 2, noPaidHours: 1 });
  });
});
