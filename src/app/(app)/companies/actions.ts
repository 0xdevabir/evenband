"use server";

import { redirect } from "next/navigation";
import { companyInput, createCompany } from "@/server/companies";
import { invalid, type FormState } from "@/server/forms";
import { requireUser } from "@/server/session";

export async function createCompanyAction(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.isDemo) return { error: "The sample workspace holds one company. Create an account to add your own." };
  const input = companyInput.safeParse(Object.fromEntries(data));
  if (!input.success) return invalid(input.error);
  const company = createCompany(user.id, input.data);
  redirect(`/c/${company.id}`);
}
