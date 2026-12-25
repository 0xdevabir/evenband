import "server-only";
import { and, eq, isNull, lte } from "drizzle-orm";
import { flushDeletes, getDb, schema } from "@/db/client";
import { localToday } from "@/engine/dates";
import { audit } from "./audit";

const { datasets, scenarios, sessions, users, workers } = schema;
const HOUR = 3_600_000;
let lastRun = 0;

type Rows = Pick<typeof datasets.$inferSelect, "id" | "companyId" | "label">;

/**
 * Deletes one file's workers and saved scenarios. Job scores, recorded reasons and saved reports stay.
 * Information requests keep their dates but lose the link to the person.
 */
export function deleteWorkerRows(dataset: Rows, userId: string | null, now = new Date()) {
  getDb().transaction((tx) => {
    tx.delete(scenarios).where(eq(scenarios.datasetId, dataset.id)).run();
    tx.delete(workers).where(eq(workers.datasetId, dataset.id)).run();
    tx.update(datasets).set({ rowsDeletedAt: now.toISOString() }).where(eq(datasets.id, dataset.id)).run();
  });
  flushDeletes();
  audit(dataset.companyId, userId, "delete", userId ? `Pay rows deleted from "${dataset.label}"` : `Pay rows deleted from "${dataset.label}" because their storage time ended`);
}

/** Sample files are left out: they go with the whole sample workspace after 24 hours. */
export const rowsExpired = (d: typeof datasets.$inferSelect, today = localToday()) => !d.rowsDeletedAt && !d.isSample && d.deleteRowsAfter <= today;

/** Deletes pay rows, sample workspaces and sessions whose time is up. */
export function purgeExpired(now = new Date()): { demos: number; files: number } {
  const db = getDb();
  const at = now.toISOString();
  db.delete(sessions).where(lte(sessions.expiresAt, at)).run();
  const demos = db.delete(users).where(and(eq(users.isDemo, true), lte(users.expiresAt, at))).run().changes;
  if (demos) flushDeletes();
  const today = localToday(now);
  const due = db.select().from(datasets).where(and(isNull(datasets.rowsDeletedAt), lte(datasets.deleteRowsAfter, today))).all().filter((d) => rowsExpired(d, today));
  for (const d of due) deleteWorkerRows(d, null, now);
  return { demos, files: due.length };
}

/** No scheduler needed: runs at startup, then at most once an hour as people use the app. */
export function purgeIfDue(now = Date.now()) {
  if (now - lastRun < HOUR) return;
  lastRun = now;
  purgeExpired(new Date(now));
}
