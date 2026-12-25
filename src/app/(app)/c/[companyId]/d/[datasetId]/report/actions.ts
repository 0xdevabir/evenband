"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/server/forms";
import { requireDataset } from "@/server/guard";
import { createSnapshot } from "@/server/reports";

export async function saveReportAction(ids: { companyId: string; datasetId: string }): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(ids.companyId, ids.datasetId);
  const made = createSnapshot(company, dataset, user.id);
  if (!made.ok) return { error: made.error };
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(`/c/${company.id}/reports/${made.id}`);
}
