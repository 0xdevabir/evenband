import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { listAudit } from "@/server/audit";
import { datasetAnalysis } from "@/server/analysis";
import { listDatasets, ownedCompany, saveSettings, type Company, type Dataset } from "@/server/companies";
import { createDemo } from "@/server/demo";
import { answerRequest, deleteRequest, listRequests, logRequest, openRequests, ownedRequest, requestInput, requestLetter } from "@/server/requests";

let userId: string, company: Company, dataset: Dataset, code: string;

beforeEach(() => {
  const demo = createDemo()!;
  userId = demo.user.id;
  company = ownedCompany(userId, demo.company.id)!;
  dataset = listDatasets(company.id)[0]!;
  getDb().delete(schema.infoRequests).where(eq(schema.infoRequests.companyId, company.id)).run();
  code = datasetAnalysis(company, dataset).paid.find((w) => w.categoryKey === "4")!.code;
});

const log = (over = {}) => {
  const made = logRequest(company, userId, { datasetId: dataset.id, code, receivedOn: "2026-10-31", channel: "worker", ...over });
  if (!made.ok) throw new Error(made.error);
  return ownedRequest(company, made.id)!;
};

test("logging works out the due date from the setting", () => {
  expect(log().dueOn).toBe("2026-12-31");
  company = { ...company, settings: saveSettings(company, { infoReply: { value: 30, unit: "days" } }) };
  expect(log().dueOn).toBe("2026-11-30");
});

test("an unknown code, a future date and another company's file are refused", () => {
  expect(logRequest(company, userId, { datasetId: dataset.id, code: "nobody", receivedOn: "2026-10-31", channel: "worker" })).toMatchObject({ ok: false, field: "code" });
  expect(requestInput.safeParse({ datasetId: dataset.id, code, receivedOn: "2999-01-01", channel: "worker" }).success).toBe(false);
  expect(requestInput.safeParse({ datasetId: dataset.id, code, receivedOn: "2026-10-31", channel: "friend" }).success).toBe(false);
  const other = createDemo()!;
  const theirs = ownedCompany(other.user.id, other.company.id)!;
  expect(logRequest(theirs, other.user.id, { datasetId: dataset.id, code, receivedOn: "2026-10-31", channel: "worker" })).toMatchObject({ ok: false, field: "datasetId" });

  const mine = log();
  expect(ownedRequest(theirs, mine.id)).toBeNull();
  expect(answerRequest(theirs, mine.id, other.user.id, "2026-12-01").ok).toBe(false);
  expect(deleteRequest(theirs, mine.id, other.user.id)).toBe(false);
  expect(ownedRequest(company, mine.id)?.answeredOn).toBeNull();
});

test("answering moves a request down and out of the open count", () => {
  const late = log();
  log({ receivedOn: "2026-11-30" });
  expect(openRequests(company, "2027-01-01")).toEqual({ open: 2, overdue: 1 });
  expect(answerRequest(company, late.id, userId, "2026-10-01")).toMatchObject({ ok: false });
  expect(answerRequest(company, late.id, userId, "2026-12-10").ok).toBe(true);
  expect(openRequests(company, "2027-01-01")).toEqual({ open: 1, overdue: 0 });
  expect(listRequests(company).at(-1)?.id).toBe(late.id);
  expect(JSON.stringify(listAudit(company.id))).not.toContain(code);
});

test("the sample's band 4 letter waits for the rule, then leaves the averages out", () => {
  const request = log();
  expect(requestLetter(company, request).state).toBe("blocked");
  company = { ...company, settings: saveSettings(company, { smallGroupRule: "restrict_allowed" }) };
  expect(requestLetter(company, request)).toMatchObject({ state: "ready", categoryKey: "4", averages: { shown: false } });
});

test("once the pay rows are gone the request stays, without a code or figures", () => {
  const request = log();
  getDb().delete(schema.workers).where(eq(schema.workers.datasetId, dataset.id)).run();
  const after = ownedRequest(company, request.id)!;
  expect(after).toMatchObject({ code: null, workerId: null, receivedOn: "2026-10-31" });
  expect(requestLetter(company, after)).toEqual({ state: "rows_deleted" });
});
