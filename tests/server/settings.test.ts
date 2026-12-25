import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { addDays, addMonths, localToday } from "@/engine/dates";
import { listAudit } from "@/server/audit";
import { datasetAnalysis } from "@/server/analysis";
import { createSession, createUser, userForToken } from "@/server/auth";
import { createCompany, listDatasets, ownedCompany, ownedDataset, type Company, type Dataset } from "@/server/companies";
import { importDataset } from "@/server/datasets";
import { confirms, deleteAccount, deleteCompany, deleteDataset } from "@/server/deletion";
import { createSnapshot, listSnapshots, ownedSnapshot } from "@/server/reports";
import { listRequests, logRequest, requestLetter } from "@/server/requests";
import { deleteWorkerRows, purgeExpired } from "@/server/retention";
import { settingsInput, updateCompany } from "@/server/settings";
import { samplePayload } from "@/sample/payload";

let n = 0;
let userId: string, company: Company, dataset: Dataset;
const rows = (id = dataset.id) => getDb().select().from(schema.workers).where(eq(schema.workers.datasetId, id)).all().length;

beforeEach(async () => {
  getDb().delete(schema.users).run();
  userId = (await createUser(`settings${n++}@example.eu`, "correct horse battery"))!.id;
  company = createCompany(userId, { name: "Muster GmbH", country: "SK", headcount: 180 });
  const made = importDataset(company, userId, samplePayload());
  if (!made.ok) throw new Error("import failed");
  dataset = ownedDataset(company, made.datasetId)!;
  // The sample scores nothing by itself, so put every job in one band.
  getDb().update(schema.jobs).set({ overrideBand: 3 }).where(eq(schema.jobs.datasetId, dataset.id)).run();
  getDb().insert(schema.scenarios).values({ datasetId: dataset.id, categoryKey: "3", name: "Floor", params: {} }).run();
  const { code } = datasetAnalysis(company, dataset).paid[0]!;
  if (!logRequest(company, userId, { datasetId: dataset.id, code, receivedOn: "2026-10-31", channel: "worker" }).ok) throw new Error("request failed");
});

/** The form exactly as a browser sends it, for the company's current settings. */
const form = (over: Record<string, string> = {}) => {
  const s = company.settings;
  return {
    name: company.name, country: company.country, headcount: String(company.headcount), periodStart: s.periodStart, periodEnd: s.periodEnd,
    firstReportDate: s.firstReportDate ?? "", frequencyYears: String(s.frequencyYears ?? ""), flagThreshold: String(s.flagThresholdBps / 100),
    flagBasis: s.flagBasis, flagDirection: s.flagDirection, remedyMonths: String(s.remedyMonths), infoReplyValue: String(s.infoReply.value),
    infoReplyUnit: s.infoReply.unit, headlinePay: s.headlinePay, hoursBasis: s.hoursBasis, variableBase: s.variableBase, quartileTies: s.quartileTies,
    smallGroupRule: s.smallGroupRule, minGroupSize: String(s.minGroupSize), retentionDays: String(s.retentionDays), ...over,
  };
};
const save = (over: Record<string, string>) => {
  const result = updateCompany(company, userId, settingsInput.parse(form(over)));
  company = ownedCompany(userId, company.id)!;
  return result;
};
const badFields = (over: Record<string, string>) => {
  const r = settingsInput.safeParse(form(over));
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path.join(".")))];
};

test("every setting is saved, checked and written to the log in words", () => {
  expect(save({})).toMatchObject({ ok: true, changed: 0 });
  expect(save({ flagThreshold: "4,25", infoReplyValue: "30", infoReplyUnit: "days", smallGroupRule: "restrict_allowed", name: "Muster AG" })).toMatchObject({ ok: true, changed: 4 });
  expect(company.name).toBe("Muster AG");
  expect(company.settings).toMatchObject({ flagThresholdBps: 425, infoReply: { value: 30, unit: "days" }, smallGroupRule: "restrict_allowed" });
  // Settings that live on the Group page are kept.
  expect(company.settings.criteriaWeights.skills).toBe(25);
  const log = listAudit(company.id).filter((e) => e.kind === "settings").map((e) => e.detail);
  expect(log).toContain("Flag a category at: 5% or more changed to 4.25% or more");
  expect(log).toHaveLength(4);
});

test("values outside the limits are refused", () => {
  expect(badFields({ flagThreshold: "0.4" })).toEqual(["flagThreshold"]);
  expect(badFields({ flagThreshold: "20.01" })).toEqual(["flagThreshold"]);
  expect(badFields({ flagThreshold: "5e0" })).toEqual(["flagThreshold"]);
  expect(badFields({ remedyMonths: "0", retentionDays: "29", minGroupSize: "1" })).toEqual(["remedyMonths", "minGroupSize", "retentionDays"]);
  expect(badFields({ infoReplyValue: "7" })).toEqual(["infoReplyValue"]);
  expect(badFields({ periodEnd: "2025-12-31" })).toEqual(["periodEnd"]);
  expect(badFields({ frequencyYears: "" })).toEqual(["frequencyYears"]);
  expect(badFields({ firstReportDate: "", frequencyYears: "" })).toEqual([]);
  expect(badFields({ flagBasis: "none", country: "XX" })).toEqual(["country", "flagBasis"]);
});

test("a new headcount moves the reporting dates unless they were set by hand", () => {
  expect(company.settings).toMatchObject({ firstReportDate: "2027-06-07", frequencyYears: 3 });
  expect(save({ headcount: "120" })).toMatchObject({ scheduleMoved: true });
  expect(company.settings).toMatchObject({ firstReportDate: "2031-06-07", frequencyYears: 3 });
  save({ firstReportDate: "2028-04-15", frequencyYears: "1" });
  expect(save({ headcount: "300" })).toMatchObject({ scheduleMoved: false });
  expect(company.settings).toMatchObject({ firstReportDate: "2028-04-15", frequencyYears: 1 });
});

test("a new storage time moves the deletion date, and never deletes by surprise", () => {
  save({ retentionDays: "60" });
  expect(ownedDataset(company, dataset.id)!.deleteRowsAfter).toBe(addDays(localToday(), 60));
  getDb().update(schema.datasets).set({ createdAt: `${addDays(localToday(), -45)}T12:00:00.000Z` }).where(eq(schema.datasets.id, dataset.id)).run();
  expect(save({ retentionDays: "30" })).toMatchObject({ ok: false, field: "retentionDays" });
  expect(company.settings.retentionDays).toBe(60);
  expect(rows()).toBe(180);
});

test("deleting only the pay rows keeps saved reports, reasons and request dates", () => {
  const made = createSnapshot(company, dataset, userId);
  if (!made.ok) throw new Error(made.error);
  const frozen = JSON.stringify(ownedSnapshot(company, made.id)!.payload);
  deleteWorkerRows(dataset, userId);
  dataset = ownedDataset(company, dataset.id)!;

  expect(rows()).toBe(0);
  expect(getDb().select().from(schema.scenarios).all()).toEqual([]);
  expect(dataset.rowsDeletedAt).not.toBeNull();
  expect(JSON.stringify(ownedSnapshot(company, made.id)!.payload)).toBe(frozen);
  const [request] = listRequests(company);
  expect(request).toMatchObject({ code: null, workerId: null, receivedOn: "2026-10-31" });
  expect(requestLetter(company, request!)).toEqual({ state: "rows_deleted" });
  expect(createSnapshot(company, dataset, userId).ok).toBe(false);
});

test("rows go when their time is up: on the clean-up run and on opening the file", () => {
  const other = importDataset(company, userId, samplePayload());
  if (!other.ok) throw new Error("import failed");
  const day = dataset.deleteRowsAfter;
  expect(purgeExpired(new Date(`${addDays(day, -1)}T12:00:00`)).files).toBe(0);
  expect(rows()).toBe(180);

  getDb().update(schema.datasets).set({ deleteRowsAfter: localToday() }).where(eq(schema.datasets.id, other.datasetId)).run();
  expect(ownedDataset(company, other.datasetId)!.rowsDeletedAt).not.toBeNull();
  expect(rows(other.datasetId)).toBe(0);

  getDb().update(schema.datasets).set({ deleteRowsAfter: addMonths(localToday(), -1) }).where(eq(schema.datasets.id, dataset.id)).run();
  expect(purgeExpired().files).toBe(1);
  expect(rows()).toBe(0);
  expect(purgeExpired().files).toBe(0);
  expect(listAudit(company.id).filter((e) => e.kind === "delete" && e.userId === null)).toHaveLength(2);
});

test("deleting a file removes everything about it except saved reports", () => {
  const made = createSnapshot(company, dataset, userId);
  if (!made.ok) throw new Error(made.error);
  expect(deleteDataset(company, dataset, userId)).toBe(true);
  expect(listDatasets(company.id)).toEqual([]);
  expect(rows()).toBe(0);
  expect(listRequests(company)).toEqual([]);
  expect(getDb().select().from(schema.jobs).where(eq(schema.jobs.datasetId, dataset.id)).all()).toEqual([]);
  expect(listSnapshots(company.id)).toMatchObject([{ id: made.id, datasetId: null }]);
});

test("deleting a company or an account leaves nothing behind and does not touch anyone else", async () => {
  const stranger = (await createUser(`stranger${n}@example.eu`, "correct horse battery"))!;
  const theirs = createCompany(stranger.id, { name: "Other", country: "DE", headcount: 200 });
  expect(deleteCompany(company, stranger.id)).toBe(false);
  expect(deleteDataset(theirs, dataset, stranger.id)).toBe(false);
  expect(rows()).toBe(180);

  if (!createSnapshot(company, dataset, userId).ok) throw new Error("no report");
  expect(deleteCompany(company, userId)).toBe(true);
  expect(rows()).toBe(0);
  for (const table of [schema.datasets, schema.snapshots, schema.infoRequests, schema.auditEvents]) {
    expect(getDb().select().from(table).where(eq(table.companyId, company.id)).all()).toEqual([]);
  }

  company = createCompany(userId, { name: "Second", country: "SK", headcount: 10 });
  const { token } = createSession(userId);
  expect(deleteAccount(userId)).toBe(true);
  expect(userForToken(token)).toBeNull();
  expect(ownedCompany(userId, company.id)).toBeNull();
  expect(ownedCompany(stranger.id, theirs.id)?.name).toBe("Other");
});

test("typed confirmation has to match", () => {
  expect(confirms(" Muster GmbH ", "Muster GmbH")).toBe(true);
  for (const typed of ["muster gmbh", "", null, "Muster"]) expect(confirms(typed, "Muster GmbH")).toBe(false);
});
