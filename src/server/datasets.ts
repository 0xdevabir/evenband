import "server-only";
import { getDb, schema } from "@/db/client";
import { addDays, localToday } from "@/engine/dates";
import { validateImport, type ImportCheck, type ImportPayload } from "@/import/validate";
import { audit } from "./audit";
import type { Company } from "./companies";

const { datasets, jobs, workers } = schema;

function* chunks<T>(items: T[], size: number) {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size);
}

export type ImportOutcome = { ok: true; datasetId: string; categorySource: "file" | "scored" } | { ok: false; check: ImportCheck };

/** Checks everything again, then saves the dataset, its jobs and its workers in one transaction. */
export function importDataset(company: Company, userId: string, payload: ImportPayload, isSample = false): ImportOutcome {
  const check = validateImport(payload);
  if (check.errors.length) return { ok: false, check };

  const datasetId = getDb().transaction((tx) => {
    const dataset = tx
      .insert(datasets)
      .values({
        companyId: company.id,
        label: payload.label,
        currency: payload.currency,
        periodStart: payload.periodStart,
        periodEnd: payload.periodEnd,
        categorySource: check.categorySource,
        categoryNote: check.categorySource === "file" ? payload.categoryNote || null : null,
        isSample,
        rowsTotal: check.workers.length,
        deleteRowsAfter: addDays(localToday(), isSample ? 1 : company.settings.retentionDays),
      })
      .returning()
      .get();
    const titles = [...new Set(check.workers.map((w) => w.jobTitle))];
    const jobIds = new Map<string, string>();
    for (const part of chunks(titles, 500)) {
      for (const job of tx.insert(jobs).values(part.map((title) => ({ datasetId: dataset.id, title }))).returning().all()) {
        jobIds.set(job.title, job.id);
      }
    }
    for (const part of chunks(check.workers, 500)) {
      tx.insert(workers)
        .values(part.map(({ jobTitle, category, ...w }) => ({ ...w, datasetId: dataset.id, jobId: jobIds.get(jobTitle)!, categoryOverride: category })))
        .run();
    }
    return dataset.id;
  });
  audit(company.id, userId, "import", `Imported ${check.workers.length} workers and ${check.summary.jobs} job titles`);
  return { ok: true, datasetId, categorySource: check.categorySource };
}
