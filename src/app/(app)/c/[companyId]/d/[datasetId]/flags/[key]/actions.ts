"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { invalid, type FormState } from "@/server/forms";
import { requireDataset } from "@/server/guard";
import { reasonInput, remediedInput, remedyInput, reopenRemedy, saveReason, saveRemedied, saveRemedy } from "@/server/reviews";
import type { Company, Dataset } from "@/server/companies";

const field = (data: FormData, name: string) => String(data.get(name) ?? "");
type Write<T> = (company: Company, dataset: Dataset, userId: string, key: string, input: T) => boolean;

async function run<T>(ids: Ids, parsed: z.ZodSafeParseResult<T>, write: Write<T>, ok: string): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(ids.companyId, ids.datasetId);
  if (!parsed.success) return invalid(parsed.error);
  if (!write(company, dataset, user.id, ids.key, parsed.data)) return { error: "This category is no longer flagged, so nothing was saved. Reload the page." };
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok };
}

type Ids = { companyId: string; datasetId: string; key: string };

export async function reasonAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const ready = field(data, "intent") === "ready";
  const parsed = reasonInput.safeParse({
    ready,
    factors: data.getAll("factors"),
    reason: field(data, "reason"),
    repsView: field(data, "repsView"),
    repsDate: field(data, "repsDate"),
  });
  return run(ids, parsed, saveReason, ready ? "Reason recorded." : "Draft saved. The category still counts as open.");
}

export async function remedyAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const parsed = remedyInput.safeParse({ remedyNote: field(data, "remedyNote"), remedyDue: field(data, "remedyDue") });
  return run(ids, parsed, saveRemedy, "Remedy planned.");
}

export async function remediedAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const parsed = remediedInput.safeParse({ remediedAt: field(data, "remediedAt"), remediedNote: field(data, "remediedNote") });
  return run(ids, parsed, saveRemedied, "Recorded as remedied.");
}

export async function reopenAction(ids: Ids): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(ids.companyId, ids.datasetId);
  if (!reopenRemedy(company, dataset, user.id, ids.key)) return { error: "Nothing to open again." };
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: "Open again." };
}
