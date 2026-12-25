"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import type { FormState } from "@/server/forms";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

const Context = createContext<{ state: FormState; pending: boolean }>({ state: null, pending: false });

/** A form that keeps what the user typed when the server finds a problem. */
export function ActionForm({
  action,
  children,
  confirmText,
  ...rest
}: { action: Action; children: ReactNode; confirmText?: string } & Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  const [state, dispatch, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.fields) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return (
    <Context value={{ state, pending }}>
      <form
        {...rest}
        ref={form}
        action={dispatch}
        onSubmit={(event) => {
          // React clears a form after its action runs. Dispatching by hand keeps the values.
          event.preventDefault();
          if (confirmText && !window.confirm(confirmText)) return;
          const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
          startTransition(() => dispatch(data));
        }}
      >
        {children}
      </form>
    </Context>
  );
}

export function SubmitButton({ children, busy = "Saving...", ...rest }: ComponentProps<"button"> & { busy?: string }) {
  const { pending } = useContext(Context);
  return (
    <button className="btn btn-main" {...rest} type="submit" disabled={pending || rest.disabled}>
      {pending ? busy : children}
    </button>
  );
}

export function FormMessage() {
  const { state } = useContext(Context);
  return (
    <div aria-live="polite">
      {state?.error && <p className="note note-flag mb-4">{state.error}</p>}
      {state?.ok && !state.error && <p className="note note-good mb-4">{state.ok}</p>}
    </div>
  );
}

export function useFieldError(name: string) {
  return useContext(Context).state?.fields?.[name];
}

/** Label, optional hint, control and error, wired together for screen readers. */
export function Field({
  name,
  label,
  hint,
  children,
}: {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  children: (props: { id: string; name: string; className: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const error = useFieldError(name);
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {hint && <p className="hint mb-1.5" id={`${id}-hint`}>{hint}</p>}
      {children({ id, name, className: "input", "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {error && <p className="mt-1 text-flag" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function TextField({ name, label, hint, ...rest }: { name: string; label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "name">) {
  return <Field name={name} label={label} hint={hint}>{(props) => <input {...props} {...rest} />}</Field>;
}

export function TextArea({ name, label, hint, ...rest }: { name: string; label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"textarea">, "name">) {
  return <Field name={name} label={label} hint={hint}>{(props) => <textarea {...props} {...rest} />}</Field>;
}

export function SelectField({
  name,
  label,
  hint,
  options,
  placeholder,
  ...rest
}: {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  options: { value: string; label: string }[];
  placeholder?: string;
} & Omit<ComponentProps<"select">, "name">) {
  return (
    <Field name={name} label={label} hint={hint}>
      {(props) => (
        <select {...props} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}
