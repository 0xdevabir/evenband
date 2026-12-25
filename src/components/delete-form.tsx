import type { ReactNode } from "react";
import type { FormState } from "@/server/forms";
import { ActionForm, FormMessage, SubmitButton, TextField } from "./form";

/** Closed by default. The button works only when the name was typed in full. */
export function DeleteForm({
  title,
  children,
  expected,
  what,
  button,
  action,
}: {
  title: string;
  children: ReactNode;
  expected: string;
  /** What `expected` is, for the field label: "file name", "company name". */
  what: string;
  button: string;
  action: (state: FormState, data: FormData) => Promise<FormState>;
}) {
  return (
    <details className="border-b border-rule py-3">
      <summary className="font-semibold">{title}</summary>
      <div className="measure mt-3 space-y-4 pb-3">
        {children}
        <ActionForm action={action} className="max-w-sm space-y-4">
          <TextField name="confirm" label={<>To confirm, type the {what}: <span className="font-normal">{expected}</span></>} autoComplete="off" spellCheck={false} />
          <FormMessage />
          <SubmitButton className="btn btn-danger" busy="Deleting...">{button}</SubmitButton>
        </ActionForm>
      </div>
    </details>
  );
}
