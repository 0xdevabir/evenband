"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invalid, type FormState } from "@/server/forms";
import { requireCompany, requireRequest } from "@/server/guard";
import { answeredInput, answerRequest, deleteRequest, logRequest, requestInput } from "@/server/requests";

type Ids = { companyId: string; requestId: string };

export async function logRequestAction(companyId: string, _: FormState, data: FormData): Promise<FormState> {
  const { user, company } = await requireCompany(companyId);
  const parsed = requestInput.safeParse(Object.fromEntries(["datasetId", "code", "receivedOn", "channel"].map((k) => [k, data.get(k) ?? ""])));
  if (!parsed.success) return invalid(parsed.error);
  const made = logRequest(company, user.id, parsed.data);
  if (!made.ok) return { error: "Check the marked fields.", fields: { [made.field]: made.error } };
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(`/c/${company.id}/requests/${made.id}/letter`);
}

export async function answerAction(ids: Ids, _: FormState, data: FormData): Promise<FormState> {
  const { user, company, request } = await requireRequest(ids.companyId, ids.requestId);
  const parsed = answeredInput.safeParse({ answeredOn: data.get("answeredOn") });
  if (!parsed.success) return invalid(parsed.error);
  const done = answerRequest(company, request.id, user.id, parsed.data.answeredOn);
  if (!done.ok) return { error: "Check the marked fields.", fields: { answeredOn: done.error! } };
  revalidatePath(`/c/${company.id}`, "layout");
  return { ok: "Marked as answered." };
}

export async function deleteRequestAction(ids: Ids): Promise<FormState> {
  const { user, company, request } = await requireRequest(ids.companyId, ids.requestId);
  deleteRequest(company, request.id, user.id);
  revalidatePath(`/c/${company.id}`, "layout");
  redirect(`/c/${company.id}/requests`);
}
