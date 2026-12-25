"use client";

import { useState } from "react";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextArea, TextField, useFieldError } from "@/components/form";
import { FACTORS, MIN_REASON, REPS_DISAGREE, REPS_VIEW } from "@/rules/factors";
import { reasonAction, remediedAction, remedyAction, reopenAction } from "./actions";

type Ids = { companyId: string; datasetId: string; key: string };
export interface ReviewValues {
  factors: string[];
  reason: string;
  repsView: string;
  repsDate: string;
  ready: boolean;
  remedyNote: string;
  remedyDue: string;
}

export function ReasonForm({ ids, values, today }: { ids: Ids; values: ReviewValues; today: string }) {
  const [factors, setFactors] = useState(values.factors);
  const [view, setView] = useState(values.repsView);
  const [length, setLength] = useState(values.reason.trim().length);
  const notices = FACTORS.filter((f) => factors.includes(f.key)).flatMap((f) => ("notice" in f ? [f] : []));

  return (
    <ActionForm action={reasonAction.bind(null, ids)} className="measure space-y-5" noValidate>
      <fieldset>
        <legend className="label">What leads to the difference?</legend>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {FACTORS.map((f) => (
            <label key={f.key} className="flex min-h-9 items-center gap-2.5">
              <input
                type="checkbox" name="factors" value={f.key} checked={factors.includes(f.key)} className="size-4.5 accent-primary"
                onChange={(e) => setFactors(e.target.checked ? [...factors, f.key] : factors.filter((k) => k !== f.key))}
              />
              {f.label}
            </label>
          ))}
        </div>
        <FactorError />
      </fieldset>
      {notices.map((f) => <p key={f.key} className="note"><strong>{f.label}.</strong> {f.notice}</p>)}
      <TextArea
        name="reason" label="Reason" defaultValue={values.reason} rows={5} onInput={(e) => setLength(e.currentTarget.value.trim().length)}
        hint={`Say how the factor applies to these jobs, and where the evidence is. At least ${MIN_REASON} characters to mark it ready${length > 0 && length < MIN_REASON ? `, now ${length}` : ""}. Do not name anyone.`}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="repsView" label="Workers' representatives" value={view} onChange={(e) => setView(e.target.value)} placeholder="Choose"
          options={Object.entries(REPS_VIEW).map(([value, label]) => ({ value, label }))}
        />
        {(view === "agreed" || view === "did_not_agree") && <TextField name="repsDate" label="Date of their view" type="date" max={today} defaultValue={values.repsDate} />}
      </div>
      {view === "did_not_agree" && <p className="note note-flag">{REPS_DISAGREE}</p>}
      <FormMessage />
      <div className="flex flex-wrap gap-3">
        <SubmitButton name="intent" value="ready">{values.ready ? "Save reason" : "Mark reason ready"}</SubmitButton>
        <SubmitButton name="intent" value="draft" className="btn">{values.ready ? "Turn back into a draft" : "Save draft"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function FactorError() {
  const error = useFieldError("factors");
  return error ? <p className="mt-1 text-flag" role="alert">{error}</p> : null;
}

export function RemedyForm({ ids, values }: { ids: Ids; values: ReviewValues }) {
  return (
    <ActionForm action={remedyAction.bind(null, ids)} className="measure space-y-5" noValidate>
      <TextArea name="remedyNote" label="What will change" defaultValue={values.remedyNote} rows={3} hint="For example, a new pay floor for the category and the month it starts." />
      <div className="sm:max-w-56"><TextField name="remedyDue" label="Done by" type="date" defaultValue={values.remedyDue} /></div>
      <FormMessage />
      <SubmitButton>{values.remedyNote ? "Save remedy" : "Plan this remedy"}</SubmitButton>
    </ActionForm>
  );
}

export function RemediedForm({ ids, today }: { ids: Ids; today: string }) {
  return (
    <ActionForm action={remediedAction.bind(null, ids)} className="measure space-y-5" noValidate>
      <TextArea name="remediedNote" label="What was done" rows={3} />
      <div className="sm:max-w-56"><TextField name="remediedAt" label="Date it was done" type="date" max={today} /></div>
      <FormMessage />
      <SubmitButton>Record as remedied</SubmitButton>
    </ActionForm>
  );
}

export function ReopenForm({ ids }: { ids: Ids }) {
  return (
    <ActionForm action={reopenAction.bind(null, ids)}>
      <FormMessage />
      <SubmitButton className="btn btn-small" busy="Opening...">Open again</SubmitButton>
    </ActionForm>
  );
}
