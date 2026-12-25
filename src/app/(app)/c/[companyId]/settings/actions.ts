"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { plural } from "@/components/format";
import { confirms, deleteAccount, deleteCompany, deleteDataset } from "@/server/deletion";
import { invalid, type FormState } from "@/server/forms";
import { requireCompany, requireDataset } from "@/server/guard";
import { deleteWorkerRows } from "@/server/retention";
import { stopSession } from "@/server/session";
import { settingsInput, updateCompany } from "@/server/settings";

const NO_MATCH: FormState = { error: "Nothing was deleted.", fields: { confirm: "This does not match. Type it exactly as shown." } };
type Ids = { companyId: string; datasetId: string };

export async function saveSettingsAction(companyId: string, _: FormState, data: FormData): Promise<FormState> {
  const { user, company } = await requireCompany(companyId);
  const parsed = settingsInput.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(parsed.error);
  const saved = updateCompany(company, user.id, parsed.data);
  if (!saved.ok) return { error: "Nothing was saved. Check the marked field.", fields: { [saved.field]: saved.error } };
  if (saved.changed === 0) return { ok: "Nothing had changed." };
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: `Saved ${plural(saved.changed, "change")}.${saved.scheduleMoved ? " The reporting dates moved with the new number of workers." : ""}` };
}

export async function deleteRowsAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(ids.companyId, ids.datasetId);
  if (!confirms(data.get("confirm"), dataset.label)) return NO_MATCH;
  if (!dataset.rowsDeletedAt) deleteWorkerRows(dataset, user.id);
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(`/c/${company.id}/settings#delete`);
}

export async function deleteDatasetAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const { user, company, dataset } = await requireDataset(ids.companyId, ids.datasetId);
  if (!confirms(data.get("confirm"), dataset.label)) return NO_MATCH;
  deleteDataset(company, dataset, user.id);
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(`/c/${company.id}/settings#delete`);
}

/** In a sample workspace the company is all there is, so the temporary account goes with it. */
export async function deleteCompanyAction(companyId: string, _: FormState, data: FormData): Promise<FormState> {
  const { user, company } = await requireCompany(companyId);
  if (!confirms(data.get("confirm"), company.name)) return NO_MATCH;
  if (user.isDemo) {
    await stopSession();
    deleteAccount(user.id);
    redirect("/");
  }
  deleteCompany(company, user.id);
  revalidatePath("/companies");
  redirect("/companies");
}
