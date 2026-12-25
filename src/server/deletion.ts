import "server-only";
import { and, eq } from "drizzle-orm";
import { flushDeletes, getDb, schema } from "@/db/client";
import { audit } from "./audit";
import type { Company, Dataset } from "./companies";

const { companies, datasets, users } = schema;

/** What the person typed has to match the name on screen. Spaces around it are forgiven. */
export const confirms = (typed: unknown, expected: string) => typeof typed === "string" && typed.trim() === expected.trim();

/** The file, its workers, jobs, reasons, scenarios and information requests. Saved reports stay. */
export function deleteDataset(company: Company, dataset: Dataset, userId: string) {
  const gone = getDb().delete(datasets).where(and(eq(datasets.id, dataset.id), eq(datasets.companyId, company.id))).run().changes > 0;
  if (gone) {
    flushDeletes();
    audit(company.id, userId, "delete", `File "${dataset.label}" deleted with everything recorded about it, except saved reports`);
  }
  return gone;
}

/** Everything about the company, saved reports and the activity log included. */
export function deleteCompany(company: Company, userId: string) {
  const gone = getDb().delete(companies).where(and(eq(companies.id, company.id), eq(companies.userId, userId))).run().changes > 0;
  if (gone) flushDeletes();
  return gone;
}

/** The account, all its companies and all its sessions. */
export function deleteAccount(userId: string) {
  const gone = getDb().delete(users).where(eq(users.id, userId)).run().changes > 0;
  if (gone) flushDeletes();
  return gone;
}
