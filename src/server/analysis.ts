import "server-only";
import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb, schema } from "@/db/client";
import { flagCategory, type CategoryFlag } from "@/engine/flags";
import { paidHours, yearlyHours } from "@/engine/hours";
import { computeMeasures, groupByCategory, payWorkers, type CategoryMeasure, type Measures } from "@/engine/measures";
import { bandFor, isScored, jobPoints } from "@/engine/scoring";
import type { PaidWorker, Worker } from "@/engine/types";
import type { Settings } from "@/rules/settings";
import type { Company, Dataset } from "./companies";

export type Job = typeof schema.jobs.$inferSelect;

/** The band a job sits in: moved by hand first, then its score. Null until it is scored. */
export function jobBand(job: Job, settings: Pick<Settings, "criteriaWeights" | "bandWidth">) {
  const levels = { skills: job.skills, effort: job.effort, responsibility: job.responsibility, conditions: job.conditions };
  const points = isScored(levels) ? jobPoints(levels, settings.criteriaWeights) : null;
  const scored = points === null ? null : bandFor(points, settings.bandWidth);
  return { points, scored, band: job.overrideBand ?? scored };
}

export const datasetJobs = (datasetId: string) =>
  getDb().select().from(schema.jobs).where(eq(schema.jobs.datasetId, datasetId)).orderBy(asc(schema.jobs.title)).all();

export interface DatasetWorker extends Worker {
  code: string;
  jobTitle: string;
}
export type PaidDatasetWorker = PaidWorker & DatasetWorker;

/** Hours and categories are worked out on every read, so a settings change applies at once. */
export function datasetWorkers(company: Company, dataset: Dataset): DatasetWorker[] {
  const jobs = new Map(datasetJobs(dataset.id).map((j) => [j.id, { title: j.title, band: jobBand(j, company.settings).band }]));
  return getDb()
    .select()
    .from(schema.workers)
    .where(eq(schema.workers.datasetId, dataset.id))
    .orderBy(asc(schema.workers.code))
    .all()
    .map((w) => {
      const job = jobs.get(w.jobId)!;
      const band = job.band === null ? null : String(job.band);
      return {
        id: w.id,
        code: w.code,
        jobTitle: job.title,
        sex: w.sex,
        categoryKey: dataset.categorySource === "file" ? w.categoryOverride : band,
        baseCents: w.baseCents,
        varCents: w.varCents,
        hoursHundredths: paidHours(w, dataset, company.settings.hoursBasis),
        yearlyHoursHundredths: w.weeklyHoursH === null ? null : yearlyHours(w.weeklyHoursH),
        location: w.location,
        performance: w.performance,
        startDate: w.startDate,
      };
    });
}

export interface CategoryResult {
  measure: CategoryMeasure;
  flag: CategoryFlag;
  workers: PaidDatasetWorker[];
}

export interface Analysis {
  paid: PaidDatasetWorker[];
  excluded: DatasetWorker[];
  measures: Measures;
  categories: CategoryResult[];
}

export function analyse(workers: DatasetWorker[], settings: Settings): Analysis {
  const { paid, noPaidHours } = payWorkers(workers) as { paid: PaidDatasetWorker[]; noPaidHours: DatasetWorker[] };
  const measures = computeMeasures(workers, settings);
  const groups = groupByCategory(paid) as Map<string, PaidDatasetWorker[]>;
  return {
    paid,
    excluded: noPaidHours,
    measures,
    categories: measures.categories.map((measure) => ({
      measure,
      flag: flagCategory(measure, settings),
      workers: groups.get(measure.key)!,
    })),
  };
}

/** One read per request, however many components ask. */
export const datasetAnalysis = cache((company: Company, dataset: Dataset) => analyse(datasetWorkers(company, dataset), company.settings));

/** Categories that came with the file, with the job titles in each. No pay and no gender split. */
export function fileCategories(datasetId: string): { key: string; titles: string[] }[] {
  const rows = getDb()
    .selectDistinct({ key: schema.workers.categoryOverride, title: schema.jobs.title })
    .from(schema.workers)
    .innerJoin(schema.jobs, eq(schema.jobs.id, schema.workers.jobId))
    .where(eq(schema.workers.datasetId, datasetId))
    .orderBy(asc(schema.jobs.title))
    .all();
  const keys = [...new Set(rows.map((r) => r.key ?? ""))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return keys.map((key) => ({ key, titles: rows.filter((r) => (r.key ?? "") === key).map((r) => r.title) }));
}

/** Jobs that still have no band. Always 0 when the categories came with the file. */
export const unscoredJobs = (company: Company, dataset: Dataset) =>
  dataset.categorySource === "file" ? 0 : datasetJobs(dataset.id).filter((j) => jobBand(j, company.settings).band === null).length;

/** "Band 3" for scored jobs, or the category name from the file. */
export const categoryLabel = (dataset: Pick<Dataset, "categorySource">, key: string) => (dataset.categorySource === "file" ? key : `Band ${key}`);
