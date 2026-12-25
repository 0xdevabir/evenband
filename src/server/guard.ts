import "server-only";
import { notFound } from "next/navigation";
import { ownedCompany, ownedDataset, type Company, type Dataset } from "./companies";
import { ownedSnapshot, type Snapshot } from "./reports";
import { requireUser } from "./session";
import type { User } from "./auth";

/** Session, then the record through the user's own company, else 404. */
export async function requireCompany(companyId: string): Promise<{ user: User; company: Company }> {
  const user = await requireUser();
  const company = ownedCompany(user.id, companyId);
  return company ? { user, company } : notFound();
}

export async function requireDataset(
  companyId: string,
  datasetId: string,
): Promise<{ user: User; company: Company; dataset: Dataset }> {
  const { user, company } = await requireCompany(companyId);
  const dataset = ownedDataset(company, datasetId);
  return dataset ? { user, company, dataset } : notFound();
}

export async function requireSnapshot(
  companyId: string,
  snapshotId: string,
): Promise<{ user: User; company: Company; snapshot: Snapshot }> {
  const { user, company } = await requireCompany(companyId);
  const snapshot = ownedSnapshot(company, snapshotId);
  return snapshot ? { user, company, snapshot } : notFound();
}
