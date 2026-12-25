import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { lowestFloor } from "@/engine/simulate";
import { datasetAnalysis } from "@/server/analysis";
import { listDatasets, ownedCompany, saveSettings, type Company, type Dataset } from "@/server/companies";
import { createDemo } from "@/server/demo";
import { deleteScenario, listScenarios, saveScenario, scenarioInput } from "@/server/scenarios";

let userId: string, company: Company, dataset: Dataset;
beforeEach(() => {
  const demo = createDemo()!;
  userId = demo.user.id;
  company = ownedCompany(userId, demo.company.id)!;
  dataset = listDatasets(company.id)[0]!;
});
const band = (key: string) => datasetAnalysis(company, dataset).categories.find((c) => c.measure.key === key)!.workers;

test("a floor is saved, listed with its result, and deleted", () => {
  const floorCents = lowestFloor(band("3"), company.settings)!;
  expect(saveScenario(company, dataset, userId, "3", scenarioInput.parse({ name: " Floor ", employerBps: 2_000, plan: { mode: "floor", floorCents } }))).toBeNull();
  const [row] = listScenarios(company, dataset, "3");
  expect(row).toMatchObject({ name: "Floor", plan: { floorCents }, view: { flagged: false } });
  expect(row!.view.employer).not.toBeNull();
  expect(listScenarios(company, dataset, "5")).toEqual([]);
  // Another category cannot delete it.
  expect(deleteScenario(company, dataset, userId, "5", row!.id)).toBe(false);
  expect(deleteScenario(company, dataset, userId, "3", row!.id)).toBe(true);
  expect(listScenarios(company, dataset, "3")).toEqual([]);
});

test("a saved scenario follows the rules in force", () => {
  const floorCents = lowestFloor(band("3"), company.settings)!;
  saveScenario(company, dataset, userId, "3", { name: "Floor", employerBps: 0, plan: { mode: "floor", floorCents } });
  company = { ...company, settings: saveSettings(company, { flagThresholdBps: 300 }) };
  expect(listScenarios(company, dataset, "3")[0]!.view.flagged).toBe(true);
});

test("only people in the category can be raised, and bad plans are refused", () => {
  const outsider = band("5")[0]!.id;
  expect(saveScenario(company, dataset, userId, "3", { name: "x", employerBps: 0, plan: { mode: "percent", ids: [outsider], bps: 300 } })).toMatch(/no longer in this category/);
  expect(getDb().select().from(schema.scenarios).where(eq(schema.scenarios.datasetId, dataset.id)).all()).toEqual([]);
  for (const plan of [{ mode: "floor", floorCents: -1 }, { mode: "percent", ids: [], bps: 300 }, { mode: "percent", ids: ["a"], bps: 0 }, { mode: "other" }, null])
    expect(scenarioInput.safeParse({ name: "x", employerBps: 0, plan }).success).toBe(false);
});
