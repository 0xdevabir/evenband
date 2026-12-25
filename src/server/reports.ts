import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { flushDeletes, getDb, schema } from "@/db/client";
import { isIsoDate, localToday } from "@/engine/dates";
import { buildReport, type ReportPayload } from "@/report/snapshot";
import { categoryLabel, datasetAnalysis, unscoredJobs } from "./analysis";
import { audit } from "./audit";
import type { Company, Dataset } from "./companies";
import { flagRows, submittedOn } from "./flags";

const { snapshots } = schema;
export type Snapshot = Omit<typeof snapshots.$inferSelect, "payload"> & { payload: ReportPayload };

const parse = (row: typeof snapshots.$inferSelect): Snapshot => ({ ...row, payload: row.payload as ReportPayload });

export const listSnapshots = (companyId: string): Snapshot[] =>
  getDb().select().from(snapshots).where(eq(snapshots.companyId, companyId)).orderBy(desc(snapshots.createdAt)).all().map(parse);

export function ownedSnapshot(company: Company, id: string): Snapshot | null {
  const row = getDb().select().from(snapshots).where(and(eq(snapshots.id, id), eq(snapshots.companyId, company.id))).get();
  return row ? parse(row) : null;
}

/** Codes that could not be an ordinary word or number, so a match means a person is named. */
const looksLikeCode = (code: string) => code.length >= 3 && /\d/.test(code) && /[a-z]/i.test(code);

/** Freezes figures, reasons and settings. Later edits do not reach a saved report. */
export function createSnapshot(company: Company, dataset: Dataset, userId: string): { ok: true; id: string } | { ok: false; error: string } {
  if (dataset.rowsDeletedAt) return { ok: false, error: "The pay rows for this file were deleted, so no new report can be made from it." };
  if (unscoredJobs(company, dataset) > 0) return { ok: false, error: "Some jobs have no band yet. Score them first, or measure (g) would be incomplete." };
  const { paid, excluded, measures } = datasetAnalysis(company, dataset);
  const payload = buildReport({
    today: localToday(),
    company,
    dataset,
    measures,
    submittedOn: submittedOn(dataset.id),
    categories: flagRows(company, dataset).map((r) => ({
      label: categoryLabel(dataset, r.measure.key),
      measure: r.measure,
      flagged: r.flag.flagged,
      review: r.review,
      remediedAt: r.clearedBy?.on ?? null,
    })),
  });

  const codes = new Set([...paid, ...excluded].map((w) => w.code.toLowerCase()).filter(looksLikeCode));
  const named = payload.categories.find(({ review: r }) =>
    [r?.reason, r?.remedyNote, r?.remediedNote].some((t) => t?.toLowerCase().split(/[^\p{L}\p{N}_-]+/u).some((word) => codes.has(word))),
  );
  if (named) return { ok: false, error: `The notes for ${named.label} contain a worker code. Reports must not point to one person, so take the code out and save the report again.` };

  const { id } = getDb()
    .insert(snapshots)
    .values({ companyId: company.id, datasetId: dataset.id, title: `Pay gap report ${dataset.label}`, payload })
    .returning({ id: snapshots.id })
    .get();
  audit(company.id, userId, "report", "Report saved");
  return { ok: true, id };
}

const pastDay = z.string().refine(isIsoDate, "Enter a date.").refine((d) => d <= localToday(), "This date is in the future.");
export const confirmInput = z.object({
  confirmedBy: z.string().trim().min(1, "Enter the name of the person who confirms.").max(120, "Use 120 characters or fewer."),
  confirmedAt: pastDay,
});
export const submittedInput = z.object({ submittedOn: pastDay });

/** Only the sign-off columns can change. The payload has no update path. */
function update(company: Company, id: string, set: Partial<Pick<Snapshot, "confirmedBy" | "confirmedAt" | "submittedOn">>) {
  return getDb().update(snapshots).set(set).where(and(eq(snapshots.id, id), eq(snapshots.companyId, company.id))).run().changes > 0;
}

export function confirmSnapshot(company: Company, id: string, userId: string, input: z.infer<typeof confirmInput>) {
  const ok = update(company, id, input);
  if (ok) audit(company.id, userId, "report", "Management confirmation recorded on a report");
  return ok;
}

export function submitSnapshot(company: Company, id: string, userId: string, input: z.infer<typeof submittedInput>) {
  const ok = update(company, id, input);
  if (ok) audit(company.id, userId, "report", "Submission date recorded on a report");
  return ok;
}

export function deleteSnapshot(company: Company, id: string, userId: string) {
  const ok = getDb().delete(snapshots).where(and(eq(snapshots.id, id), eq(snapshots.companyId, company.id))).run().changes > 0;
  if (ok) {
    flushDeletes();
    audit(company.id, userId, "delete", "Report deleted");
  }
  return ok;
}
