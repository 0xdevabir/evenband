"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invalid, type FormState } from "@/server/forms";
import { requireSnapshot } from "@/server/guard";
import { confirmInput, confirmSnapshot, deleteSnapshot, submitSnapshot, submittedInput } from "@/server/reports";

type Ids = { companyId: string; snapshotId: string };

export async function confirmAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const { user, company, snapshot } = await requireSnapshot(ids.companyId, ids.snapshotId);
  const parsed = confirmInput.safeParse({ confirmedBy: data.get("confirmedBy"), confirmedAt: data.get("confirmedAt") });
  if (!parsed.success) return invalid(parsed.error);
  confirmSnapshot(company, snapshot.id, user.id, parsed.data);
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: "Confirmation recorded." };
}

export async function submittedAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const { user, company, snapshot } = await requireSnapshot(ids.companyId, ids.snapshotId);
  const parsed = submittedInput.safeParse({ submittedOn: data.get("submittedOn") });
  if (!parsed.success) return invalid(parsed.error);
  submitSnapshot(company, snapshot.id, user.id, parsed.data);
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: "Submission date recorded." };
}

export async function deleteReportAction(ids: Ids): Promise<FormState> {
  const { user, company, snapshot } = await requireSnapshot(ids.companyId, ids.snapshotId);
  deleteSnapshot(company, snapshot.id, user.id);
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(snapshot.datasetId ? `/c/${company.id}/d/${snapshot.datasetId}/report` : `/c/${company.id}`);
}
