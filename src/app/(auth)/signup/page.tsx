import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { signupAllowed } from "@/server/env";
import { MIN_PASSWORD_LENGTH } from "@/server/password";
import { currentUser } from "@/server/session";
import { signUpAction } from "../actions";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUp() {
  if ((await currentUser())?.isDemo === false) redirect("/companies");
  if (!signupAllowed()) {
    return (
      <>
        <h1>New accounts are switched off</h1>
        <p className="mt-4">Ask the person who runs this server for an account, or <Link href="/signin">sign in</Link>.</p>
      </>
    );
  }
  return (
    <>
      <h1>Create an account</h1>
      <p className="mt-3">Your pay data stays on the server that runs this copy of EvenBand. No email is sent.</p>
      <ActionForm action={signUpAction} className="mt-6 space-y-5">
        <TextField name="email" label="Email" type="email" autoComplete="username" required />
        <TextField
          name="password"
          label="Password"
          hint={`${MIN_PASSWORD_LENGTH} characters or more. Keep it somewhere safe: there is no reset email.`}
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <FormMessage />
        <SubmitButton busy="Creating account...">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-8">Already have one? <Link href="/signin">Sign in</Link>.</p>
    </>
  );
}
