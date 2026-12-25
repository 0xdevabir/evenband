import type { z } from "zod";

/** What a form action returns. `error` is shown above the button, `fields` next to each input. */
export type FormState = { error?: string; ok?: string; fields?: Record<string, string> } | null;

export function invalid(error: z.ZodError): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
  return { error: "Check the fields marked below.", fields };
}
