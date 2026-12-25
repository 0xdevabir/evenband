"use server";

import { revalidatePath } from "next/cache";
import { invalid, type FormState } from "@/server/forms";
import { groupingInput, saveGrouping, type GroupingInput } from "@/server/grouping";
import { requireDataset } from "@/server/guard";

export async function saveGroupingAction(companyId: string, datasetId: string, input: GroupingInput): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(companyId, datasetId);
  const parsed = groupingInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  saveGrouping(company, dataset, user.id, parsed.data);
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: "Grouping saved." };
}
