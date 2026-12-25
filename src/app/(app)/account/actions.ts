"use server";

import { redirect } from "next/navigation";
import { confirms, deleteAccount } from "@/server/deletion";
import type { FormState } from "@/server/forms";
import { requireUser, stopSession } from "@/server/session";

export async function deleteAccountAction(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!user.isDemo && !confirms(data.get("confirm"), user.email)) {
    return { error: "Nothing was deleted.", fields: { confirm: "This does not match. Type it exactly as shown." } };
  }
  await stopSession();
  deleteAccount(user.id);
  redirect("/");
}
