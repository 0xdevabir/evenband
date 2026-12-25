import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { localToday } from "@/engine/dates";
import { flagStanding, type FlagStanding } from "@/engine/flags";
import type { Gap } from "@/engine/types";
import { ratioToPay, stripBand } from "@/engine/strip";
import { meanToNumber, TICKS_PER_UNIT } from "@/engine/money";
import { gapInWords } from "@/engine/flags";
import type { Settings } from "@/rules/settings";
import type { StripData } from "@/components/band-strip";
import { datasetAnalysis, type CategoryResult } from "./analysis";
import type { Company, Dataset } from "./companies";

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
  /** Null when the category is not flagged. */
  standing: FlagStanding | null;
}

export function flagRows(company: Company, dataset: Dataset, today = localToday()): FlagRow[] {
  const reviews = datasetReviews(dataset.id);
  const submitted = submittedOn(dataset.id);
  return datasetAnalysis(company, dataset).categories.map((c) => {
    const review = reviews.get(c.measure.key) ?? null;
    return { ...c, review, standing: c.flag.flagged ? flagStanding(review, submitted, today, company.settings.remedyMonths) : null };
  });
}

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
