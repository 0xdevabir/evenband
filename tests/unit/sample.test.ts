import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { flagCategory, reachesThreshold } from "@/engine/flags";
import { paidHours } from "@/engine/hours";
import { categoryMeasure, computeMeasures, payWorkers } from "@/engine/measures";
import { percentToFixed } from "@/engine/money";
import { isSmallGroup } from "@/engine/privacy";
import { bandFor, jobPoints } from "@/engine/scoring";
import type { Gap, PaidWorker } from "@/engine/types";
import { toCsv } from "@/import/csv";
import { validateImport } from "@/import/validate";
import { defaultSettings } from "@/rules/settings";
import { SAMPLE_HEADER, SAMPLE_JOBS, SAMPLE_PERIOD, sampleRows } from "@/sample/generate";
import { samplePayload } from "@/sample/payload";

const settings = defaultSettings();
const check = validateImport(samplePayload());
const { paid } = payWorkers(
  check.workers.map((w) => ({
    ...w,
    id: w.code,
    hoursHundredths: paidHours(w, SAMPLE_PERIOD, "contractual"),
    categoryKey: String(bandFor(jobPoints(SAMPLE_JOBS[w.jobTitle]!, settings.criteriaWeights), settings.bandWidth)),
  })),
);
const { categories, mean } = computeMeasures(paid, settings);
const percent = (gap: Gap) => (gap.ok ? Number(percentToFixed(gap.gap, 4)) : NaN);
const total = (key: string) => percent(categories.find((c) => c.key === key)!.total);
const within = (key: string, pick: (w: PaidWorker) => unknown) => {
  const group = paid.filter((w) => w.categoryKey === key);
  return [...new Set(group.map(pick))].map((v) => categoryMeasure(key, group.filter((w) => pick(w) === v), settings).total);
};

test("the committed file is what the generator makes", () => {
  expect(readFileSync("public/sample/evenband-sample-2026.csv", "utf8")).toBe(toCsv([[...SAMPLE_HEADER], ...sampleRows()]));
});

test("it imports cleanly", () => {
  expect(check.errors).toEqual([]);
  expect(check.warnings).toEqual([]);
  expect(check.workers).toHaveLength(180);
});

test("size and mix", () => {
  const share = (is: (w: (typeof check.workers)[number]) => boolean) => check.workers.filter(is).length / 180;
  expect(new Set(check.workers.map((w) => w.jobTitle)).size).toBe(14);
  expect(categories).toHaveLength(7);
  expect(Math.abs(share((w) => w.weeklyHoursH! < 4000) - 0.2)).toBeLessThan(0.04);
  expect(Math.abs(share((w) => w.varCents > 0) - 0.55)).toBeLessThan(0.04);
  expect(share((w) => w.startDate! > "2026-01-01")).toBeGreaterThan(0.05);
  expect(new Set(check.workers.map((w) => w.location)).size).toBe(2);
  expect(check.workers.every((w) => w.performance && w.startDate)).toBe(true);
  expect(percent(mean)).toBeGreaterThan(5);
  expect(percent(mean)).toBeLessThan(25);
});

test("exactly three categories are flagged", () => {
  expect(categories.filter((c) => flagCategory(c, settings).flagged).map((c) => c.key)).toEqual(["3", "5", "6"]);
});

test("band 3: no factor explains the gap", () => {
  const tenure = (w: PaidWorker) => (w.startDate! > "2025-01-01" ? "short" : w.startDate! > "2022-01-01" ? "middle" : "long");
  for (const pick of [(w: PaidWorker) => w.location, (w: PaidWorker) => w.performance, tenure]) {
    for (const gap of within("3", pick)) expect(percent(gap)).toBeGreaterThan(5);
  }
});

test("band 5: the gap is there overall and gone within each site", () => {
  for (const gap of within("5", (w) => w.location)) {
    expect(Math.min(gap.nMen, gap.nWomen)).toBeGreaterThanOrEqual(5);
    expect(reachesThreshold(gap, settings)).toBe(false);
  }
});

test("band 6: women are paid more", () => expect(total("6")).toBeLessThan(-5));

test("one single-sex category, one with fewer than 5 men, one just below the line", () => {
  expect(categories.filter((c) => !c.nMen || !c.nWomen).map((c) => c.key)).toEqual(["1"]);
  expect(categories.filter((c) => isSmallGroup(c.nWomen, c.nMen, 5)).map((c) => [c.key, c.nMen])).toEqual([["4", 4]]);
  expect(total("2")).toBeGreaterThan(4.5);
  expect(total("2")).toBeLessThan(5);
});
