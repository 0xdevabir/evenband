"use client";

import { memo, useCallback, useEffect, useId, useMemo, useState, useTransition } from "react";
import { bandFor, bandRange, isScored, jobPoints, MAX_BAND, nearLine, type Weights } from "@/engine/scoring";
import { plural } from "@/components/format";
import { CRITERIA_TEXT, MIN_OVERRIDE_REASON } from "@/rules/criteria";
import { CRITERIA, type Criterion } from "@/rules/settings";
import type { FormState } from "@/server/forms";
import { saveGroupingAction } from "./actions";

interface JobDraft {
  id: string;
  title: string;
  skills: number | null;
  effort: number | null;
  responsibility: number | null;
  conditions: number | null;
  overrideBand: number | null;
  overrideReason: string;
}
interface Draft {
  weights: Weights;
  weightsReason: string;
  bandWidth: number;
  jobs: JobDraft[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function JobsForm({ companyId, datasetId, initial }: { companyId: string; datasetId: string; initial: Draft }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [result, setResult] = useState<FormState>(null);
  const [pending, start] = useTransition();

  const { weights, bandWidth } = draft;
  const weightTotal = CRITERIA.reduce((sum, c) => sum + weights[c], 0);
  const usable = weightTotal === 100 && bandWidth >= 20 && bandWidth <= 200;
  const savedJobs = useMemo(() => new Map(saved.jobs.map((j) => [j.id, j])), [saved]);
  const changedJobs = draft.jobs.filter((j) => !same(j, savedJobs.get(j.id)));
  const rulesChanged = !same({ ...draft, jobs: 0 }, { ...saved, jobs: 0 });
  const dirty = changedJobs.length > 0 || rulesChanged;
  const unscored = draft.jobs.filter((j) => j.overrideBand === null && !isScored(levelsOf(j))).length;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = useCallback((id: string, patch: Partial<JobDraft>) => {
    setResult(null);
    setDraft((d) => ({ ...d, jobs: d.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));
  }, []);
  const changeRules = (patch: Partial<Draft>) => {
    setResult(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = () =>
    start(async () => {
      const sent = draft;
      const outcome = await saveGroupingAction(companyId, datasetId, {
        weights: sent.weights,
        weightsReason: sent.weightsReason,
        bandWidth: sent.bandWidth,
        jobs: changedJobs,
      });
      setResult(outcome);
      if (outcome?.ok) setSaved(sent);
    });

  // The server reports errors by position in the list that was sent.
  const jobError = (id: string) => result?.fields?.[`jobs.${changedJobs.findIndex((j) => j.id === id)}.overrideReason`];

  return (
    <>
      <Ladder draft={draft} usable={usable} />
      <LevelGuide open={unscored === draft.jobs.length} />
      <WeightsPanel draft={draft} total={weightTotal} errors={result?.fields} onChange={changeRules} />

      <section className="mt-10">
        <h2>Jobs</h2>
        <p className="mt-1 text-muted">
          {unscored ? `${plural(unscored, "job")} not scored yet. The category gaps wait until every job has a band.` : "Every job has a band."}
        </p>
        <div aria-hidden className={`${GRID} mt-4 border-b border-ink pb-2 text-table font-semibold text-muted max-lg:hidden`}>
          <span>Job title</span>
          {CRITERIA.map((c) => <span key={c}>{CRITERIA_TEXT[c].label}</span>)}
          <span>Band</span>
        </div>
        <ul className="max-lg:mt-3">
          {draft.jobs.map((job) => (
            <JobRow key={job.id} job={job} weights={weights} bandWidth={bandWidth} usable={usable} error={jobError(job.id)} onChange={change} />
          ))}
        </ul>
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink bg-paper px-4 py-3 sm:mx-0 sm:px-0">
        <button type="button" className="btn btn-main" disabled={!dirty || !usable || pending} onClick={save}>
          {pending ? "Saving..." : "Save grouping"}
        </button>
        <p aria-live="polite" className={result?.error ? "text-flag" : "text-muted"}>
          {result?.error ??
            (dirty
              ? [changedJobs.length > 0 && plural(changedJobs.length, "job"), rulesChanged && "the weights or band width"].filter(Boolean).join(" and ") + " changed, not saved yet."
              : (result?.ok ?? "No unsaved changes."))}
        </p>
      </div>
    </>
  );
}

const GRID = "lg:grid lg:grid-cols-[minmax(9rem,1fr)_repeat(4,9.25rem)_8.5rem] lg:gap-x-3";

const levelsOf = (j: JobDraft) => ({ skills: j.skills, effort: j.effort, responsibility: j.responsibility, conditions: j.conditions });

function place(job: JobDraft, weights: Weights, width: number, usable: boolean) {
  const levels = levelsOf(job);
  const points = usable && isScored(levels) ? jobPoints(levels, weights) : null;
  const scored = points === null ? null : bandFor(points, width);
  return { points, scored, band: job.overrideBand ?? scored };
}

/** Bands from high to low, with the jobs in each. Updates while the user scores. */
function Ladder({ draft, usable }: { draft: Draft; usable: boolean }) {
  const placed = draft.jobs.map((j) => ({ title: j.title, ...place(j, draft.weights, draft.bandWidth, usable) }));
  const top = Math.max(usable ? bandFor(500, draft.bandWidth) : MAX_BAND, ...placed.map((p) => p.band ?? 0));
  const waiting = placed.filter((p) => p.band === null);
  return (
    <section className="mt-8">
      <h2>Bands</h2>
      <ol className="mt-3 border-t border-ink">
        {Array.from({ length: top }, (_, i) => top - i).map((band) => {
          const jobs = placed.filter((p) => p.band === band);
          const range = usable ? bandRange(band, draft.bandWidth) : null;
          return (
            <li key={band} className={`grid grid-cols-[5.5rem_1fr] gap-x-3 border-b border-rule px-3 py-2 sm:grid-cols-[5rem_7.5rem_1fr] ${jobs.length ? "bg-band" : "text-muted"}`}>
              <span className="font-semibold">Band {band}</span>
              <span className="num max-sm:hidden">{range && range.from <= range.to ? `${range.from} to ${range.to}` : ""}</span>
              <span>{jobs.length ? jobs.map((j) => j.title).join(", ") : "No jobs"}</span>
            </li>
          );
        })}
        {waiting.length > 0 && (
          <li className="grid grid-cols-[5.5rem_1fr] gap-x-3 px-3 py-2 sm:grid-cols-[12.5rem_1fr] sm:gap-x-6">
            <span className="font-semibold">Not scored</span>
            <span>{waiting.map((j) => j.title).join(", ")}</span>
          </li>
        )}
      </ol>
    </section>
  );
}

function LevelGuide({ open }: { open: boolean }) {
  return (
    <details className="mt-6 border-y border-rule py-3" open={open}>
      <summary className="font-semibold text-primary">What the levels mean</summary>
      <div className="mt-3 grid gap-x-8 gap-y-6 md:grid-cols-2">
        {CRITERIA.map((c) => (
          <div key={c}>
            <h3>{CRITERIA_TEXT[c].label}</h3>
            <p className="hint">{CRITERIA_TEXT[c].covers}</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-table marker:font-semibold">
              {CRITERIA_TEXT[c].levels.map((text) => <li key={text}>{text}</li>)}
            </ol>
          </div>
        ))}
      </div>
    </details>
  );
}

function WeightsPanel({
  draft,
  total,
  errors,
  onChange,
}: {
  draft: Draft;
  total: number;
  errors?: Record<string, string>;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const id = useId();
  const number = (value: string) => Math.max(0, Math.min(999, Math.round(Number(value) || 0)));
  const equal = CRITERIA.every((c) => draft.weights[c] === 25);
  return (
    <details className="border-b border-rule py-3" open={!equal || undefined}>
      <summary className="font-semibold text-primary">Weights and band width</summary>
      <p className="hint measure mt-2">
        The Directive sets no weights. These apply to every import of this company. Points are weight x level, added up: 100 at the lowest, 500 at the highest.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-5">
        {CRITERIA.map((c: Criterion) => (
          <label key={c} className="field">
            <span>{CRITERIA_TEXT[c].label} %</span>
            <input
              className="input"
              type="number"
              min={0}
              max={100}
              value={draft.weights[c]}
              aria-invalid={total !== 100 || undefined}
              onChange={(e) => onChange({ weights: { ...draft.weights, [c]: number(e.target.value) } })}
            />
          </label>
        ))}
        <label className="field">
          <span>Band width</span>
          <input
            className="input"
            type="number"
            min={20}
            max={200}
            value={draft.bandWidth}
            aria-invalid={draft.bandWidth < 20 || draft.bandWidth > 200 || undefined}
            onChange={(e) => onChange({ bandWidth: number(e.target.value) })}
          />
        </label>
      </div>
      <p aria-live="polite" className={`mt-2 ${total === 100 ? "text-muted" : "text-flag"}`}>
        {total === 100 ? "The weights add up to 100." : `The weights add up to ${total}. They must add up to 100.`}
        {(draft.bandWidth < 20 || draft.bandWidth > 200) && " Band width must be from 20 to 200 points."}
      </p>
      {!equal && (
        <div className="measure mt-3">
          <label className="label" htmlFor={id}>Why these weights</label>
          <textarea
            id={id}
            className="input"
            maxLength={1000}
            value={draft.weightsReason}
            aria-invalid={errors?.weightsReason ? true : undefined}
            onChange={(e) => onChange({ weightsReason: e.target.value })}
          />
          {errors?.weightsReason && <p className="mt-1 text-flag">{errors.weightsReason}</p>}
        </div>
      )}
    </details>
  );
}

const JobRow = memo(function JobRow({
  job,
  weights,
  bandWidth,
  usable,
  error,
  onChange,
}: {
  job: JobDraft;
  weights: Weights;
  bandWidth: number;
  usable: boolean;
  error?: string;
  onChange: (id: string, patch: Partial<JobDraft>) => void;
}) {
  const [moving, setMoving] = useState(false);
  const panel = useId();
  const { points, scored, band } = place(job, weights, bandWidth, usable);
  const moved = job.overrideBand !== null;
  const open = moving || Boolean(error);
  return (
    <li className="border-b border-rule py-3 [content-visibility:auto] [contain-intrinsic-size:auto_4rem]">
      <div className={`${GRID} lg:items-center`}>
        <h3 className="font-sans! text-base! tracking-normal!">{job.title}</h3>
        <div className="grid grid-cols-1 gap-x-3 gap-y-2 max-lg:my-2 sm:max-lg:grid-cols-2 lg:contents">
          {CRITERIA.map((c) => (
            <fieldset key={c} className="flex items-center max-lg:justify-between lg:block">
              <legend className="sr-only">{CRITERIA_TEXT[c].label} for {job.title}</legend>
              <span aria-hidden className="text-table text-muted lg:hidden">{CRITERIA_TEXT[c].label}</span>
              <span className="flex">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    title={CRITERIA_TEXT[c].levels[n - 1]}
                    className="num relative -ml-px flex h-9 w-9 items-center justify-center border border-edge bg-surface first:ml-0 hover:bg-band has-checked:z-1 has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-white has-focus-visible:z-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-1 has-focus-visible:outline-primary lg:h-8 lg:w-[1.8rem]"
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={`${job.id}-${c}`}
                      value={n}
                      checked={job[c] === n}
                      onChange={() => onChange(job.id, { [c]: n })}
                    />
                    {n}
                  </label>
                ))}
              </span>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 lg:block">
          <span className="font-semibold">{band === null ? "Not scored" : `Band ${band}`}</span>{" "}
          {points !== null && <span className="num text-table text-muted">{points} points</span>}
          <span className="text-table lg:block">
            {moved ? `Moved by hand${scored ? ` from Band ${scored}` : ""}. ` : points !== null && nearLine(points, bandWidth) ? "Near the line. " : ""}
            <button type="button" className="link-btn" aria-expanded={open} aria-controls={panel} onClick={() => setMoving(!open)}>
              {open ? "Close" : "Move"}<span className="sr-only"> {job.title}</span>
            </button>
          </span>
        </div>
      </div>
      {open && (
        <div id={panel} className="note mt-3 grid gap-4 sm:grid-cols-[11rem_1fr]">
          <label className="field">
            <span>Place in</span>
            <select
              className="input"
              value={job.overrideBand ?? ""}
              onChange={(e) => onChange(job.id, { overrideBand: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Its scored band</option>
              {Array.from({ length: MAX_BAND }, (_, i) => <option key={i} value={i + 1}>Band {i + 1}</option>)}
            </select>
          </label>
          {moved && (
            <label className="field">
              <span>Reason, tied to the four criteria</span>
              <textarea
                className="input min-h-16!"
                maxLength={1000}
                value={job.overrideReason}
                aria-invalid={error ? true : undefined}
                onChange={(e) => onChange(job.id, { overrideReason: e.target.value })}
              />
              <span className={`text-table ${error ? "text-flag" : "text-muted"}`}>
                {error ?? `At least ${MIN_OVERRIDE_REASON} characters. ${job.overrideReason.trim().length} so far.`}
              </span>
            </label>
          )}
        </div>
      )}
    </li>
  );
});
