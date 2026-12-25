import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { flushDeletes, getDb, schema } from "@/db/client";
import { isIsoDate, localToday } from "@/engine/dates";
import { replyDueOn, requestState } from "@/engine/requests";
import { buildLetter, type Letter } from "@/report/letter";
import { datasetAnalysis } from "./analysis";
import { audit } from "./audit";
import { ownedDataset, type Company } from "./companies";

const { infoRequests, workers, datasets } = schema;

export const CHANNELS = {
  worker: "The worker",
  representative: "Workers' representatives",
  equality_body: "An equality body",
} as const;
export type Channel = keyof typeof CHANNELS;

export type InfoRequest = typeof infoRequests.$inferSelect;
/** `code` is null once the worker's rows are gone. */
export type RequestRow = InfoRequest & { code: string | null; fileLabel: string | null };

const today = () => localToday();
const pastDay = z.string().refine(isIsoDate, "Enter a date.").refine((d) => d <= today(), "This date is in the future.");

export const requestInput = z.object({
  datasetId: z.string().min(1, "Choose a file."),
  code: z.string().trim().min(1, "Enter the worker code.").max(100, "Use 100 characters or fewer."),
  receivedOn: pastDay,
  channel: z.enum(["worker", "representative", "equality_body"], "Choose who asked."),
});
export const answeredInput = z.object({ answeredOn: pastDay });

const rows = () =>
  getDb()
    .select({ request: infoRequests, code: workers.code, fileLabel: datasets.label })
    .from(infoRequests)
    .leftJoin(workers, eq(workers.id, infoRequests.workerId))
    .leftJoin(datasets, eq(datasets.id, infoRequests.datasetId))
    .$dynamic();
const flat = (r: { request: InfoRequest; code: string | null; fileLabel: string | null }): RequestRow => ({ ...r.request, code: r.code, fileLabel: r.fileLabel });

/** Unanswered first, the nearest due date on top. */
export const listRequests = (company: Company): RequestRow[] =>
  rows()
    .where(eq(infoRequests.companyId, company.id))
    .orderBy(asc(infoRequests.dueOn), asc(infoRequests.createdAt))
    .all()
    .map(flat)
    .sort((a, b) => Number(Boolean(a.answeredOn)) - Number(Boolean(b.answeredOn)));

export function ownedRequest(company: Company, id: string): RequestRow | null {
  const row = rows().where(and(eq(infoRequests.id, id), eq(infoRequests.companyId, company.id))).get();
  return row ? flat(row) : null;
}

export const openRequests = (company: Company, on = today()) => {
  const states = getDb()
    .select({ dueOn: infoRequests.dueOn })
    .from(infoRequests)
    .where(and(eq(infoRequests.companyId, company.id), isNull(infoRequests.answeredOn)))
    .all()
    .map((r) => requestState(r.dueOn, null, on));
  return { open: states.length, overdue: states.filter((s) => s === "overdue").length };
};

export function logRequest(
  company: Company,
  userId: string,
  input: z.infer<typeof requestInput>,
): { ok: true; id: string } | { ok: false; field: "datasetId" | "code"; error: string } {
  const dataset = ownedDataset(company, input.datasetId);
  if (!dataset || dataset.rowsDeletedAt) return { ok: false, field: "datasetId", error: "Choose a file that still has its pay rows." };
  const worker = getDb().select({ id: workers.id }).from(workers).where(and(eq(workers.datasetId, dataset.id), eq(workers.code, input.code))).get();
  if (!worker) return { ok: false, field: "code", error: `There is no worker with this code in ${dataset.label}.` };
  const { id } = getDb()
    .insert(infoRequests)
    .values({
      companyId: company.id,
      datasetId: dataset.id,
      workerId: worker.id,
      receivedOn: input.receivedOn,
      dueOn: replyDueOn(input.receivedOn, company.settings.infoReply),
      channel: input.channel,
    })
    .returning({ id: infoRequests.id })
    .get();
  audit(company.id, userId, "request", "Information request logged");
  return { ok: true, id };
}

export function answerRequest(company: Company, id: string, userId: string, answeredOn: string): { ok: boolean; error?: string } {
  const request = ownedRequest(company, id);
  if (!request) return { ok: false, error: "This request no longer exists." };
  if (answeredOn < request.receivedOn) return { ok: false, error: "The reply cannot be dated before the request." };
  getDb().update(infoRequests).set({ answeredOn }).where(eq(infoRequests.id, request.id)).run();
  audit(company.id, userId, "request", "Information request marked as answered");
  return { ok: true };
}

export function deleteRequest(company: Company, id: string, userId: string) {
  const ok = getDb().delete(infoRequests).where(and(eq(infoRequests.id, id), eq(infoRequests.companyId, company.id))).run().changes > 0;
  if (ok) {
    flushDeletes();
    audit(company.id, userId, "delete", "Information request deleted");
  }
  return ok;
}

export type RequestLetter =
  | { state: "rows_deleted" }
  | (Letter & { dataset: NonNullable<ReturnType<typeof ownedDataset>>; categoryKey: string | null });

/** Worked out from the file each time, so nothing about the reply is stored twice. */
export function requestLetter(company: Company, request: RequestRow): RequestLetter {
  const dataset = request.datasetId ? ownedDataset(company, request.datasetId) : null;
  if (!dataset || dataset.rowsDeletedAt || !request.workerId) return { state: "rows_deleted" };
  const { paid, excluded } = datasetAnalysis(company, dataset);
  const worker = paid.find((w) => w.id === request.workerId) ?? excluded.find((w) => w.id === request.workerId);
  if (!worker) return { state: "rows_deleted" };
  const letter = buildLetter(worker, paid.filter((w) => w.categoryKey === worker.categoryKey), company.settings);
  return { ...letter, dataset, categoryKey: worker.categoryKey };
}
