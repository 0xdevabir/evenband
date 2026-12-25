import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { workerVersion } from "@/report/snapshot";
import { listAudit } from "@/server/audit";
import { listDatasets, ownedCompany, saveSettings, type Company, type Dataset } from "@/server/companies";
import { createDemo } from "@/server/demo";
import { submittedOn } from "@/server/flags";
import { confirmInput, confirmSnapshot, createSnapshot, deleteSnapshot, listSnapshots, ownedSnapshot, submitSnapshot } from "@/server/reports";
import { saveReason } from "@/server/reviews";

let userId: string, company: Company, dataset: Dataset;
const save = () => {
  // Fresh objects, because results are cached per object within a request.
  const made = createSnapshot({ ...company }, { ...dataset }, userId);
  if (!made.ok) throw new Error(made.error);
  return made.id;
};
const reason = (text: string) =>
  saveReason(company, dataset, userId, "5", { ready: true, factors: ["location"], reason: text, repsView: "agreed", repsDate: "2026-12-01" });

beforeEach(() => {
  const demo = createDemo()!;
  userId = demo.user.id;
  company = ownedCompany(userId, demo.company.id)!;
  dataset = listDatasets(company.id)[0]!;
});

test("later edits do not change a saved report", () => {
  reason("The northern site pays a site allowance agreed in 2024.");
  const id = save();
  const before = JSON.stringify(ownedSnapshot(company, id)!.payload);
  expect(before).toContain("northern site");

  company = { ...company, settings: saveSettings(company, { flagThresholdBps: 1000, variableBase: "recipients", minGroupSize: 2 }) };
  reason("Changed afterwards, this must not appear in the old report.");
  getDb().update(schema.workers).set({ baseCents: 1 }).where(eq(schema.workers.datasetId, dataset.id)).run();
  confirmSnapshot(company, id, userId, { confirmedBy: "Head of HR", confirmedAt: "2026-12-20" });
  submitSnapshot(company, id, userId, { submittedOn: "2026-12-21" });

  const after = ownedSnapshot(company, id)!;
  expect(JSON.stringify(after.payload)).toBe(before);
  expect(after).toMatchObject({ confirmedBy: "Head of HR", submittedOn: "2026-12-21" });
  expect(submittedOn(dataset.id)).toBe("2026-12-21");
  expect(JSON.stringify(ownedSnapshot(company, save())!.payload)).not.toBe(before);
});

test("a saved report holds no worker code, and refuses one typed into a reason", () => {
  const codes = getDb().select({ code: schema.workers.code }).from(schema.workers).where(eq(schema.workers.datasetId, dataset.id)).all().map((w) => w.code);
  expect(codes).toHaveLength(180);
  const text = JSON.stringify(ownedSnapshot(company, save())!.payload);
  expect(codes.filter((c) => text.includes(c))).toEqual([]);

  reason(`The gap comes from ${codes[7]}, who moved from the northern site.`);
  expect(createSnapshot({ ...company }, { ...dataset }, userId)).toEqual({ ok: false, error: expect.stringMatching(/^The notes for Band 5 contain a worker code/) });
});

test("a draft reason stays out of the report", () => {
  saveReason(company, dataset, userId, "5", { ready: false, factors: ["location"], reason: "Unfinished thought", repsView: "", repsDate: "" });
  const payload = ownedSnapshot(company, save())!.payload;
  expect(JSON.stringify(payload)).not.toContain("Unfinished");
  expect(payload.categories.find((c) => c.label === "Band 5")?.review).toMatchObject({ status: "needs_review", reason: "", factors: [] });
});

test("the sample's worker version waits for the small-group rule, then restricts band 4", () => {
  expect(workerVersion(ownedSnapshot(company, save())!.payload)).toEqual({ blocked: true, categories: ["Band 4"] });
  company = { ...company, settings: saveSettings(company, { smallGroupRule: "restrict_allowed" }) };
  const v = workerVersion(ownedSnapshot(company, save())!.payload);
  if (v.blocked) throw new Error("blocked");
  expect(v.rows.map((r) => [r.label, r.kind])).toEqual([
    ["Band 1", "none"], ["Band 2", "gaps"], ["Band 3", "gaps"], ["Band 4", "restricted"], ["Band 5", "gaps"], ["Band 6", "gaps"], ["Band 7", "gaps"],
  ]);
});

test("reports belong to one company, survive the file and can be deleted", () => {
  const id = save();
  const other = createDemo()!.company;
  expect(ownedSnapshot(other, id)).toBeNull();
  expect(confirmSnapshot(other, id, userId, { confirmedBy: "x", confirmedAt: "2026-12-01" })).toBe(false);
  expect(deleteSnapshot(other, id, userId)).toBe(false);

  getDb().delete(schema.datasets).where(eq(schema.datasets.id, dataset.id)).run();
  expect(ownedSnapshot(company, id)).toMatchObject({ datasetId: null });
  expect(deleteSnapshot(company, id, userId)).toBe(true);
  expect(listSnapshots(company.id)).toEqual([]);
  expect(listAudit(company.id).map((a) => a.detail)).toEqual(expect.arrayContaining(["Report saved", "Report deleted"]));
});

test("confirmation needs a name and a date that is not in the future", () => {
  expect(confirmInput.safeParse({ confirmedBy: " ", confirmedAt: "2999-01-01" }).error?.issues.map((i) => i.path[0])).toEqual(["confirmedBy", "confirmedAt"]);
});
