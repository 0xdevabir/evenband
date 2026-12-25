import { expect, test } from "vitest";
import { flagCategory } from "@/engine/flags";
import { computeMeasures } from "@/engine/measures";
import type { Worker } from "@/engine/types";
import { parseCsv } from "@/import/csv";
import { buildReport, reportCsv, workerVersion, type ReportPayload } from "@/report/snapshot";
import { NOT_LEGAL_ADVICE } from "@/rules/notice";
import { defaultSettings, type Settings } from "@/rules/settings";
import { fixtureA, hourly } from "./fixture-a";

function report(workers: Worker[], over: Partial<Settings> = {}, label = (key: string) => key): ReportPayload {
  const settings = { ...defaultSettings(), ...over };
  const measures = computeMeasures(workers, settings);
  return buildReport({
    today: "2027-01-10",
    company: { name: "Example Foods", country: "SK", headcount: 150, settings },
    dataset: { label: "2026", currency: "EUR", periodStart: "2026-01-01", periodEnd: "2026-12-31", categorySource: "file", categoryNote: null, isSample: true },
    measures,
    submittedOn: null,
    categories: measures.categories.map((measure) => ({ label: label(measure.key), measure, flagged: flagCategory(measure, settings).flagged, review: null, remediedAt: null })),
  });
}

/** Six of each sex, so no small group. */
const large = (key: string, women: number, men: number) =>
  Array.from({ length: 6 }, (_, i) => [hourly(`${key}w${i}`, "F", women, 0, key), hourly(`${key}m${i}`, "M", men, 0, key)]).flat();

test("the report freezes the PRD fixture A figures as text", () => {
  const p = report(fixtureA());
  expect(p.gaps[0]!.hourly).toMatchObject({ ok: true, shown: "4.96%", exact: "4.9618", women: "24.9000", men: "26.2000" });
  expect(JSON.parse(JSON.stringify(p))).toEqual(p);
});

test("one woman in a category: her pay is not in the report, not even by subtraction", () => {
  const p = report([...large("A", 20, 21), hourly("w", "F", 33.33, 0, "B"), ...Array.from({ length: 6 }, (_, i) => hourly(`m${i}`, "M", 35, 0, "B"))]);
  const text = JSON.stringify(p);
  expect(p.averagesHidden).toBe(true);
  expect(p.categories[1]!.total).toMatchObject({ ok: true, shown: "4.77%", women: null, men: null });
  expect(p.categories[0]!.total).toMatchObject({ women: "20.0000", men: "21.0000" });
  for (const g of p.gaps) for (const view of [g.hourly, g.annual]) if (view.ok) expect([view.women, view.men]).toEqual([null, null]);
  expect(text).not.toContain("33.33");
  // With the men's 35.0000 the gap would give her pay, so that is gone as well.
  expect(text).not.toContain("35.0000");
});

test("variable pay of a single recipient is left out", () => {
  const people = large("A", 20, 20);
  people[0]!.varCents = 70_000;
  people[1]!.varCents = 80_000;
  const p = report(people, { variableBase: "recipients" });
  expect(p.averagesHidden).toBe(false);
  expect(p.gaps[1]!.hourly).toMatchObject({ ok: true, shown: "12.50%", women: null, men: null });
});

test("the worker version has gap percentages only", () => {
  const p = report([...large("A", 19, 20), ...large("B", 31.7, 30)]);
  const v = workerVersion(p);
  expect(v).toEqual({
    blocked: false, company: "Example Foods", periodStart: "2026-01-01", periodEnd: "2026-12-31", isSample: true, warn: [],
    rows: [
      { label: "A", kind: "gaps", total: "5.00%", basic: "5.00%", variable: "Not calculable", percent: 5 },
      { label: "B", kind: "gaps", total: "-5.67%", basic: "-5.67%", variable: "Not calculable", percent: -5.6667 },
    ],
  });
});

test("small groups in the worker version follow the chosen rule", () => {
  const workers = [...large("A", 19, 20), hourly("w", "F", 10, 0, "B"), hourly("m", "M", 12, 0, "B"), hourly("x", "M", 12, 0, "C")];
  expect(workerVersion(report(workers))).toEqual({ blocked: true, categories: ["B"] });
  expect(workerVersion(report(workers, { smallGroupRule: "restrict_allowed" }))).toMatchObject({
    blocked: false, warn: [], rows: [{ kind: "gaps" }, { label: "B", kind: "restricted" }, { label: "C", kind: "none", reason: "no_women" }],
  });
  expect(workerVersion(report(workers, { smallGroupRule: "no_restriction" }))).toMatchObject({ blocked: false, warn: ["B"], rows: [{}, { kind: "gaps", total: "16.67%" }, {}] });
});

test("the CSV keeps numbers numeric, makes text safe and ends with the notices", () => {
  const csv = reportCsv(report([...large("B", 31.7, 30)], {}, () => "=HYPERLINK(1)"));
  const { rows } = parseCsv(csv);
  const cells = rows.map((r) => r.cells);
  expect(cells.find((r) => r[0] === "(a)")).toEqual(["(a)", "Gender pay gap", "All workers", "Total pay", "EUR per hour", "31.7", "30", "-5.6667", "6", "6", ""]);
  expect(csv).toContain(",-5.6667,");
  expect(cells.find((r) => r[0] === "(g)")?.[2]).toBe("'=HYPERLINK(1)");
  expect(cells.at(-2)?.[0]).toBe(NOT_LEGAL_ADVICE);
  expect(cells.at(-1)?.[0]).toMatch(/^Sample data/);
  expect(cells.filter((r) => r[0] === "Setting")).toHaveLength(16);
});
