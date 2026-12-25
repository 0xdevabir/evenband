import "server-only";
import { z } from "zod";
import { getDb, schema } from "@/db/client";
import { isIsoDate, localToday } from "@/engine/dates";
import { FACTOR_KEYS, MIN_REASON } from "@/rules/factors";
import { datasetAnalysis } from "./analysis";
import { audit } from "./audit";
import type { Company, Dataset } from "./companies";

const text = z.string().trim().max(4000, "Use 4,000 characters or fewer.");
const day = z.string().refine((d) => d === "" || isIsoDate(d), "Enter a date.");
const pastDay = day.refine((d) => d === "" || d <= localToday(), "This date is in the future.");

/** Drafts may be incomplete. Marking a reason ready needs everything. */
export const reasonInput = z
  .object({
    ready: z.boolean(),
    factors: z.array(z.enum(FACTOR_KEYS)).max(FACTOR_KEYS.length),
    reason: text,
    repsView: z.enum(["", "not_consulted", "agreed", "did_not_agree"]),
    repsDate: pastDay,
  })
  .superRefine((v, ctx) => {
    if (!v.ready) return;
    const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.factors.length === 0) need("factors", "Choose at least one factor.");
    if (v.reason.length < MIN_REASON) need("reason", `Write at least ${MIN_REASON} characters. This has ${v.reason.length}.`);
    if (!v.repsView) need("repsView", "Record the representatives' view.");
    if ((v.repsView === "agreed" || v.repsView === "did_not_agree") && !v.repsDate) need("repsDate", "Enter the date they gave their view.");
  });

export const remedyInput = z.object({
  remedyNote: text.min(1, "Say what will change."),
  remedyDue: day.refine((d) => d !== "", "Enter the date it will be done."),
});

export const remediedInput = z.object({
  remediedAt: pastDay.refine((d) => d !== "", "Enter the date it was done."),
  remediedNote: text.min(1, "Say what was done."),
});

type Change = Partial<Omit<typeof schema.flagReviews.$inferInsert, "id" | "datasetId" | "categoryKey">>;

/** Writes to the review of a category that exists and is flagged now. False when it is not. */
function save(company: Company, dataset: Dataset, categoryKey: string, change: Change): boolean {
  const category = datasetAnalysis(company, dataset).categories.find((c) => c.measure.key === categoryKey);
  if (!category?.flag.flagged) return false;
  const table = schema.flagReviews;
  getDb()
    .insert(table)
    .values({ datasetId: dataset.id, categoryKey, factors: [], ...change })
    .onConflictDoUpdate({ target: [table.datasetId, table.categoryKey], set: change })
    .run();
  return true;
}

export function saveReason(company: Company, dataset: Dataset, userId: string, key: string, input: z.infer<typeof reasonInput>, now = new Date()) {
  const ok = save(company, dataset, key, {
    factors: input.factors,
    reason: input.reason,
    repsView: input.repsView || null,
    repsDate: input.repsView === "not_consulted" ? null : input.repsDate || null,
    readyAt: input.ready ? now.toISOString() : null,
  });
  if (ok) audit(company.id, userId, "review", input.ready ? "Reason for a flagged category recorded" : "Draft reason for a flagged category saved");
  return ok;
}

export function saveRemedy(company: Company, dataset: Dataset, userId: string, key: string, input: z.infer<typeof remedyInput>) {
  const ok = save(company, dataset, key, input);
  if (ok) audit(company.id, userId, "review", "Remedy for a flagged category planned");
  return ok;
}

export function saveRemedied(company: Company, dataset: Dataset, userId: string, key: string, input: z.infer<typeof remediedInput>) {
  const ok = save(company, dataset, key, input);
  if (ok) audit(company.id, userId, "review", "Remedy for a flagged category recorded as done");
  return ok;
}

/** Takes back a completion note entered by mistake. */
export function reopenRemedy(company: Company, dataset: Dataset, userId: string, key: string) {
  const ok = save(company, dataset, key, { remediedAt: null, remediedNote: null });
  if (ok) audit(company.id, userId, "review", "Remedy for a flagged category opened again");
  return ok;
}
