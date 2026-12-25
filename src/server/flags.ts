import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { cache } from "react";
import { getDb, schema } from "@/db/client";
import { localToday } from "@/engine/dates";
import { flagStanding, gapInWords, type FlagStanding, type ReviewState } from "@/engine/flags";
import type { Gap } from "@/engine/types";
import { ratioToPay, stripBand } from "@/engine/strip";
import { meanToNumber, TICKS_PER_UNIT } from "@/engine/money";
import type { Settings } from "@/rules/settings";
import type { StripData } from "@/components/band-strip";
import { datasetAnalysis, unscoredJobs, type CategoryResult } from "./analysis";
import { listDatasets, type Company, type Dataset } from "./companies";

export type Review = typeof schema.flagReviews.$inferSelect;

export const datasetReviews = (datasetId: string): Map<string, Review> =>
  new Map(getDb().select().from(schema.flagReviews).where(eq(schema.flagReviews.datasetId, datasetId)).all().map((r) => [r.categoryKey, r]));

/** The latest submission date recorded on a report made from this file. */
export const submittedOn = (datasetId: string): string | null =>
  getDb()
    .select({ on: schema.snapshots.submittedOn })
    .from(schema.snapshots)
    .where(and(eq(schema.snapshots.datasetId, datasetId), isNotNull(schema.snapshots.submittedOn)))
    .orderBy(desc(schema.snapshots.submittedOn))
    .get()?.on ?? null;

export interface FlagRow extends CategoryResult {
  review: Review | null;
  /** A later file in which this category is no longer flagged, and the day it was imported. */
  clearedBy: { label: string; on: string } | null;
  /** Null when the category is not flagged. */
  standing: FlagStanding | null;
}

/** For each flagged category, the first later file where the same category can be compared and is not flagged. */
function clearedLater(company: Company, dataset: Dataset): Map<string, { label: string; on: string }> {
  const later = listDatasets(company.id)
    .filter((d) => d.periodEnd > dataset.periodEnd && d.categorySource === dataset.categorySource && !d.rowsDeletedAt && unscoredJobs(company, d) === 0)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const found = new Map<string, { label: string; on: string }>();
  for (const d of later)
    for (const { measure, flag } of datasetAnalysis(company, d).categories)
      if (measure.total.ok && !flag.flagged && !found.has(measure.key)) found.set(measure.key, { label: d.label, on: localToday(new Date(d.createdAt)) });
  return found;
}

/** One pass per request: the rail and the page both ask. */
export const flagRows = cache((company: Company, dataset: Dataset): FlagRow[] => {
  const { categories } = datasetAnalysis(company, dataset);
  const reviews = datasetReviews(dataset.id);
  const submitted = submittedOn(dataset.id);
  const cleared = categories.some((c) => c.flag.flagged) ? clearedLater(company, dataset) : null;
  return categories.map((c) => {
    const review = reviews.get(c.measure.key) ?? null;
    if (!c.flag.flagged) return { ...c, review, clearedBy: null, standing: null };
    const clearedBy = cleared?.get(c.measure.key) ?? null;
    const state: ReviewState = {
      readyAt: review?.readyAt ?? null,
      repsView: review?.repsView ?? null,
      remedyNote: review?.remedyNote ?? null,
      remedyDue: review?.remedyDue ?? null,
      remediedAt: review?.remediedAt ?? clearedBy?.on ?? null,
    };
    return { ...c, review, clearedBy, standing: flagStanding(state, submitted, localToday(), company.settings.remedyMonths) };
  });
});

const size = (gap: Gap) => (gap.ok ? Math.abs(Number((gap.gap.num * 1_000_000n) / gap.gap.den)) : -1);

/** Flagged first with the widest gap on top, then the rest in category order. */
export function boardOrder<T extends CategoryResult>(rows: T[]): T[] {
  return [
    ...rows.filter((r) => r.flag.flagged).sort((a, b) => size(b.measure.total) - size(a.measure.total)),
    ...rows.filter((r) => !r.flag.flagged),
  ];
}

export function stripData(row: CategoryResult, label: string, currency: string, settings: Settings): StripData {
  const { total } = row.measure;
  const people = row.workers.flatMap((w) =>
    w.sex === "X" ? [] : [{ code: w.code, job: w.jobTitle, sex: w.sex, total: w.totalTicks / TICKS_PER_UNIT, basic: w.baseTicks / TICKS_PER_UNIT, variable: w.varTicks / TICKS_PER_UNIT }],
  );
  if (!total.ok) return { people, averages: null, currency, summary: `${label}: ${row.measure.nWomen} women and ${row.measure.nMen} men by hourly pay. No averages to compare.` };
  const band = stripBand(total.men, settings);
  const words = gapInWords(total.gap, settings.flagThresholdBps);
  return {
    people,
    currency,
    summary: `${label}: ${row.measure.nWomen} women and ${row.measure.nMen} men by hourly pay. Women are ${words}. ${row.flag.flagged ? "Flagged" : "Not flagged"}. The same figures are in the table.`,
    averages: {
      men: meanToNumber(total.men) / TICKS_PER_UNIT,
      women: meanToNumber(total.women) / TICKS_PER_UNIT,
      low: ratioToPay(band.low),
      high: band.high && ratioToPay(band.high),
      label: gapInWords(total.gap, settings.flagThresholdBps, "").replace(/^paid /, "").trim(),
      flagged: row.flag.reached.total,
    },
  };
}
