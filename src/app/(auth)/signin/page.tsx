import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { signupAllowed } from "@/server/env";
import { currentUser } from "@/server/session";
import { signInAction } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn() {
  if (await currentUser()) redirect("/companies");
  return (
    <>
      <h1>Sign in</h1>
      <ActionForm action={signInAction} className="mt-6 space-y-5">
        <TextField name="email" label="Email" type="email" autoComplete="username" required />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" required />
        <FormMessage />
        <SubmitButton busy="Signing in...">Sign in</SubmitButton>
      </ActionForm>
      {signupAllowed() && <p className="mt-8">No account yet? <Link href="/signup">Create one</Link>.</p>}
      <p className="hint mt-3">
        Forgot your password? EvenBand does not send email. The person who runs this server can set a new one with the
        command <code>pnpm reset-password</code>, described in the README.
      </p>
    </>
  );
}
