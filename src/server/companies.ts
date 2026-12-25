import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db/client";
import { reportingScope } from "@/engine/scope";
import { COUNTRIES } from "@/rules/countries";
import { defaultSettings, settingsSchema, type Settings } from "@/rules/settings";
import { audit } from "./audit";
import { deleteWorkerRows, rowsExpired } from "./retention";

const { companies, datasets } = schema;

export type Company = Omit<typeof companies.$inferSelect, "settings"> & { settings: Settings };
export type Dataset = typeof datasets.$inferSelect;

const parse = (row: typeof companies.$inferSelect): Company => ({ ...row, settings: settingsSchema.parse(row.settings) });

export const companyInput = z.object({
  name: z.string().trim().min(1, "Enter the company name.").max(120, "Use 120 characters or fewer."),
  country: z.string().refine((c) => COUNTRIES.some((x) => x.code === c), "Choose a country."),
  headcount: z.coerce.number("Enter a whole number of workers.").int("Enter a whole number of workers.").min(1, "Enter at least 1 worker.").max(1_000_000, "Enter a smaller number."),
});

/** Every read goes through the user, so someone else's ID looks the same as a missing one. */
export function ownedCompany(userId: string, companyId: string): Company | null {
  const row = getDb().select().from(companies).where(and(eq(companies.id, companyId), eq(companies.userId, userId))).get();
  return row ? parse(row) : null;
}

/** Rows past their date are deleted here too, so they are never shown between two hourly clean-ups. */
function withoutExpiredRows(dataset: Dataset): Dataset {
  if (!rowsExpired(dataset)) return dataset;
  const now = new Date();
  deleteWorkerRows(dataset, null, now);
  return { ...dataset, rowsDeletedAt: now.toISOString() };
}

export function ownedDataset(company: Company, datasetId: string): Dataset | null {
  const row = getDb().select().from(datasets).where(and(eq(datasets.id, datasetId), eq(datasets.companyId, company.id))).get();
  return row ? withoutExpiredRows(row) : null;
}

export const listCompanies = (userId: string) =>
  getDb().select().from(companies).where(eq(companies.userId, userId)).orderBy(asc(companies.name)).all().map(parse);

export const listDatasets = (companyId: string) =>
  getDb().select().from(datasets).where(eq(datasets.companyId, companyId)).orderBy(desc(datasets.createdAt)).all().map(withoutExpiredRows);

export function scheduleFor(headcount: number): Pick<Settings, "firstReportDate" | "frequencyYears"> {
  const scope = reportingScope(headcount);
  return scope.duty
    ? { firstReportDate: scope.firstReport, frequencyYears: scope.everyYears }
    : { firstReportDate: null, frequencyYears: null };
}

export function createCompany(userId: string, input: z.infer<typeof companyInput>, over: Partial<Settings> = {}): Company {
  const settings = { ...defaultSettings(), ...scheduleFor(input.headcount), ...over };
  const row = getDb().insert(companies).values({ userId, ...input, settings }).returning().get();
  audit(row.id, userId, "company_created", "Company created");
  return parse(row);
}

/** Merges a change into the stored settings. The whole object is checked again before it is written. */
export function saveSettings(company: Company, change: Partial<Settings>): Settings {
  const settings = settingsSchema.parse({ ...company.settings, ...change });
  getDb().update(companies).set({ settings }).where(eq(companies.id, company.id)).run();
  return settings;
}
