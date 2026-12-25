"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createUser, signIn } from "@/server/auth";
import { signupAllowed } from "@/server/env";
import { invalid, type FormState } from "@/server/forms";
import { MIN_PASSWORD_LENGTH } from "@/server/password";
import { startSession, stopSession } from "@/server/session";

const signUpInput = z.object({
  email: z.email("Enter an email address, for example name@company.eu.").max(200),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use ${MIN_PASSWORD_LENGTH} characters or more.`)
    .max(200, "Use 200 characters or fewer."),
});

const signInInput = z.object({ email: z.string().max(200), password: z.string().max(200) });

export async function signUpAction(_: FormState, data: FormData): Promise<FormState> {
  if (!signupAllowed()) return { error: "New accounts are switched off on this server. Ask the person who runs it." };
  const input = signUpInput.safeParse(Object.fromEntries(data));
  if (!input.success) return invalid(input.error);
  const user = await createUser(input.data.email, input.data.password);
  if (!user) return { error: "This email cannot be used for a new account. If it is yours, sign in instead." };
  await startSession(user);
  redirect("/companies");
}

export async function signInAction(_: FormState, data: FormData): Promise<FormState> {
  const input = signInInput.safeParse(Object.fromEntries(data));
  const result = input.success ? await signIn(input.data.email, input.data.password) : ({ ok: false, reason: "wrong" } as const);
  if (!result.ok) {
    return {
      error:
        result.reason === "blocked"
          ? "Too many failed tries for this email. Wait 15 minutes, then try again."
          : "The email or password is not right. Check both and try again.",
    };
  }
  await startSession(result.user);
  redirect("/companies");
}

export async function signOutAction() {
  await stopSession();
  redirect("/");
}
