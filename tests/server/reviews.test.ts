import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { addDays, addMonths, localToday } from "@/engine/dates";
import { listDatasets, ownedCompany, saveSettings, type Company, type Dataset } from "@/server/companies";
import { importDataset } from "@/server/datasets";
import { createDemo } from "@/server/demo";
import { flagRows } from "@/server/flags";
import { reasonInput, remediedInput, remedyInput, reopenRemedy, saveReason, saveRemedied, saveRemedy } from "@/server/reviews";
import { samplePayload } from "@/sample/payload";

let userId: string, company: Company, dataset: Dataset;
const today = localToday();
const standing = (key = "3") => flagRows({ ...company }, { ...dataset }).find((r) => r.measure.key === key)!.standing;
const reason = (over: object = {}) =>
  reasonInput.parse({ ready: true, factors: ["skills"], reason: "Level 3 operators hold a certificate that level 2 operators do not.", repsView: "agreed", repsDate: today, ...over });
const submit = (on: string) => getDb().insert(schema.snapshots).values({ companyId: company.id, datasetId: dataset.id, title: "Report", payload: {}, submittedOn: on }).run();

beforeEach(() => {
  const demo = createDemo()!;
  userId = demo.user.id;
  company = ownedCompany(userId, demo.company.id)!;
  dataset = listDatasets(company.id)[0]!;
});

test("every status in PRD 2.6 can be reached", () => {
  expect(standing()).toMatchObject({ status: "needs_review", settled: false, deadline: null });

  expect(saveReason(company, dataset, userId, "3", reason({ ready: false, reason: "", factors: [], repsView: "", repsDate: "" }))).toBe(true);
  expect(standing()).toMatchObject({ status: "needs_review" });

  saveRemedy(company, dataset, userId, "3", { remedyNote: "Pay floor from March", remedyDue: addDays(today, 90) });
  expect(standing()).toMatchObject({ status: "remedy_planned", settled: false });

  // Six months to the day still counts. One day later it does not.
  submit(addMonths(today, -6));
  expect(standing()).toMatchObject({ status: "remedy_planned", deadlinePassed: addMonths(addMonths(today, -6), 6) < today });
  submit(addMonths(today, -7));
  getDb().delete(schema.snapshots).where(eq(schema.snapshots.submittedOn, addMonths(today, -6))).run();
  expect(standing()).toMatchObject({ status: "joint_assessment_likely", settled: false, deadlinePassed: true });

  saveReason(company, dataset, userId, "3", reason());
  expect(standing()).toMatchObject({ status: "reason_recorded", settled: true });

  saveReason(company, dataset, userId, "3", reason({ repsView: "did_not_agree" }));
  expect(standing()).toMatchObject({ status: "joint_assessment_likely", settled: false, repsDisagree: true });

  saveRemedied(company, dataset, userId, "3", { remediedAt: today, remediedNote: "Floor applied to 24 people" });
  expect(standing()).toMatchObject({ status: "remedied", settled: true });
  reopenRemedy(company, dataset, userId, "3");
  expect(standing()).toMatchObject({ status: "joint_assessment_likely" });
});

test("a later file without the flag counts as remedied from its import date", () => {
  const payload = samplePayload();
  // Next year everyone has the same basic pay for the same hours.
  const next = {
    ...payload, label: "2027", periodStart: "2027-01-01", periodEnd: "2027-12-31",
    rows: payload.rows.map((r) => ({ ...r, startDate: "", endDate: "", base: "40000", variable: r.variable?.map(() => "0"), hours: "2000", weeklyHours: "", unpaid: "", overtime: "" })),
  };
  const outcome = importDataset(company, userId, next, true);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome));
  // Not grouped yet, so it says nothing about the earlier file.
  expect(standing()).toMatchObject({ status: "needs_review" });
  const old = new Map(getDb().select().from(schema.jobs).where(eq(schema.jobs.datasetId, dataset.id)).all().map((j) => [j.title, j]));
  for (const job of getDb().select().from(schema.jobs).where(eq(schema.jobs.datasetId, outcome.datasetId)).all()) {
    const { skills, effort, responsibility, conditions } = old.get(job.title)!;
    getDb().update(schema.jobs).set({ skills, effort, responsibility, conditions }).where(eq(schema.jobs.id, job.id)).run();
  }
  expect(standing()).toMatchObject({ status: "remedied", settled: true });
});

test("only a flagged category takes a review", () => {
  expect(saveReason(company, dataset, userId, "2", reason())).toBe(false);
  expect(saveReason(company, dataset, userId, "nope", reason())).toBe(false);
  company = { ...company, settings: saveSettings(company, { flagDirection: "women_lower" }) };
  expect(saveReason(company, dataset, userId, "6", reason())).toBe(false);
  expect(getDb().select().from(schema.flagReviews).where(eq(schema.flagReviews.datasetId, dataset.id)).all()).toEqual([]);
});

test("a ready reason needs a factor, 40 characters, and the representatives' view with its date", () => {
  const fields = (over: object) => reasonInput.safeParse({ ready: true, factors: [], reason: "Short", repsView: "", repsDate: "", ...over }).error?.issues.map((i) => i.path[0]);
  expect(fields({})).toEqual(["factors", "reason", "repsView"]);
  expect(fields({ factors: ["skills"], reason: "x".repeat(40), repsView: "agreed" })).toEqual(["repsDate"]);
  expect(fields({ factors: ["skills"], reason: "x".repeat(40), repsView: "not_consulted" })).toBeUndefined();
  expect(fields({ factors: ["made up"] })).toContain("factors");
  expect(fields({ ready: false })).toBeUndefined();
  expect(remedyInput.safeParse({ remedyNote: "", remedyDue: "" }).success).toBe(false);
  expect(remediedInput.safeParse({ remediedNote: "Done", remediedAt: addDays(today, 1) }).success).toBe(false);
});
