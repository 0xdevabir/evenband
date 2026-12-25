"use client";

import { useMemo, useState } from "react";
import { BandStrip, type StripPerson } from "@/components/band-strip";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { floorRange, lowestFloor, simulate, type CompanyAverages, type FlagSettings, type Plan, type SimWorker } from "@/engine/simulate";
import { stripAverages } from "@/engine/strip";
import { TICKS_PER_CENT, TICKS_PER_UNIT } from "@/engine/money";
import { planInWords, presentSimulation, type SimulationView } from "@/report/plan";
import { money } from "@/report/present";
import type { ScenarioRow } from "@/server/scenarios";
import { deleteScenarioAction, saveScenarioAction } from "./actions";

export type SimPerson = SimWorker & { code: string; job: string };
type Mode = "floor" | "percent" | "amount";

interface Props {
  ids: { companyId: string; datasetId: string; key: string };
  label: string;
  people: SimPerson[];
  company: CompanyAverages;
  settings: FlagSettings;
  currency: string;
  scenarios: ScenarioRow[];
}

const units = (ticks: number) => ticks / TICKS_PER_UNIT;
const shown = (view: SimulationView["category"]) => (view.ok ? view.shown : "None");
/** Reads a typed number, with a comma or a point. Null when it is not one. */
const typed = (text: string) => (/^\d{1,7}([.,]\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text.trim().replace(",", ".")) * 100) : null);

export function Simulator({ ids, label, people, company, settings, currency, scenarios }: Props) {
  const range = useMemo(() => floorRange(people), [people]);
  const [mode, setMode] = useState<Mode>("floor");
  const [floor, setFloor] = useState(range.min);
  const [floorText, setFloorText] = useState((range.min / 100).toFixed(2));
  const [chosen, setChosen] = useState<string[]>([]);
  const [percent, setPercent] = useState("3");
  const [amount, setAmount] = useState((range.max / 100).toFixed(2));
  const [employer, setEmployer] = useState("0");
  const [noFloor, setNoFloor] = useState(false);

  const employerBps = Math.min(10_000, typed(employer) ?? 0);
  const plan = useMemo<Plan>(() => {
    if (mode === "floor") return { mode, floorCents: floor };
    return mode === "percent" ? { mode, ids: chosen, bps: typed(percent) ?? 0 } : { mode, ids: chosen, cents: typed(amount) ?? 0 };
  }, [mode, floor, chosen, percent, amount]);

  const start = useMemo(() => presentSimulation(simulate(people, company, { mode: "floor", floorCents: 0 }, settings), 0, settings.flagThresholdBps, currency), [people, company, settings, currency]);
  const result = useMemo(() => simulate(people, company, plan, settings), [people, company, plan, settings]);
  const view = presentSimulation(result, employerBps, settings.flagThresholdBps, currency);

  // The scale stays put while the floor moves.
  const domain = useMemo(() => [...people.map((p) => units(p.totalTicks)), range.max / 100, range.min / 100], [people, range]);
  const marked = useMemo(() => people.filter((p) => p.sex !== "X"), [people]);
  const before = useMemo(() => marked.map((p) => units(p.totalTicks)), [marked]);
  const strip = useMemo(
    () => ({
      people: marked.map((p): StripPerson => {
        const raise = result.raises.get(p.id) ?? 0;
        return { code: p.code, job: p.job, sex: p.sex as "F" | "M", total: units(p.totalTicks + raise), basic: units(p.baseTicks + raise), variable: units(p.varTicks) };
      }),
      averages: stripAverages(result.category, settings),
      currency,
      summary: `${label} after the raises you are trying. The figures are listed below.`,
    }),
    [marked, result, settings, currency, label],
  );

  function moveFloor(cents: number) {
    const next = Math.min(range.max, Math.max(range.min, cents));
    setFloor(next);
    setFloorText((next / 100).toFixed(2));
    setNoFloor(false);
  }
  function find() {
    const found = lowestFloor(people, settings);
    if (found === null) setNoFloor(true);
    else moveFloor(found);
  }
  function load(s: ScenarioRow) {
    setMode(s.plan.mode);
    setEmployer(String(s.employerBps / 100));
    if (s.plan.mode === "floor") return moveFloor(s.plan.floorCents);
    setChosen(s.plan.ids);
    if (s.plan.mode === "percent") setPercent(String(s.plan.bps / 100));
    else setAmount((s.plan.cents / 100).toFixed(2));
  }

  const floorPay = money(String(floor / 100), currency);
  return (
    <div>
      <fieldset>
        <legend className="label">Who gets a raise</legend>
        <div className="flex flex-wrap gap-x-6">
          {([["floor", "Everyone below a pay floor"], ["percent", "Chosen people, by a percentage"], ["amount", "Chosen people, to an amount"]] as const).map(([value, text]) => (
            <label key={value} className="flex min-h-10 items-center gap-2.5">
              <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="size-4.5 accent-primary" />{text}
            </label>
          ))}
        </div>
      </fieldset>

      {mode === "floor" ? (
        <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
          <label className="w-36">
            <span className="label">Basic pay floor</span>
            <input
              className="input num" inputMode="decimal" value={floorText}
              onChange={(e) => { setFloorText(e.target.value); const cents = typed(e.target.value); if (cents !== null && cents >= range.min && cents <= range.max) { setFloor(cents); setNoFloor(false); } }}
              onBlur={() => moveFloor(typed(floorText) ?? floor)}
            />
          </label>
          <label className="min-w-48 flex-1">
            <span className="sr-only">Move the pay floor</span>
            <input
              type="range" min={range.min} max={range.max} step={1} value={floor} aria-valuetext={`${floorPay} an hour`}
              onChange={(e) => moveFloor(Number(e.target.value))} className="h-11 w-full accent-primary"
            />
          </label>
          <button type="button" className="btn" onClick={find}>Find the lowest floor that works</button>
        </div>
      ) : (
        <Chooser people={people} chosen={chosen} setChosen={setChosen} currency={currency}>
          {mode === "percent" ? (
            <label className="w-36"><span className="label">Raise in %</span><input className="input num" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} /></label>
          ) : (
            <label className="w-36"><span className="label">Basic pay</span><input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          )}
        </Chooser>
      )}
      <div aria-live="polite">
        {noFloor && <p className="measure note note-flag mt-4">No floor on basic pay closes this gap. Variable pay keeps it open, so look at how bonuses and allowances are set.</p>}
      </div>

      <div className="mt-5">
        <BandStrip data={strip} domain={domain} before={before} floor={mode === "floor" ? { pay: floor / 100, label: `Floor ${floorPay}`, onDrag: (pay) => moveFloor(Math.round(pay * 100)) } : undefined} />
      </div>

      <dl className="mt-3 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Figure name="Gap in this category" value={shown(view.category)} note={`Before: ${shown(start.category)}`}>
          <span className={view.flagged ? "font-semibold text-flag" : "font-semibold text-primary"}>{view.flagged ? "Still flagged" : "No longer flagged"}</span>
        </Figure>
        <Figure name="Gap in the company" value={shown(view.company)} note={`Before: ${shown(start.company)}`} />
        <Figure name="Gets a raise" value={view.raised} note={`Out of ${people.length}`} />
        <Figure name="Cost per year" value={view.cost} note={view.employer ? `Plus ${view.employer} employer costs` : "Before employer costs"} />
      </dl>
      <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2">
        <label className="w-44"><span className="label">Employer costs in %</span><input className="input num" inputMode="decimal" value={employer} onChange={(e) => setEmployer(e.target.value)} /></label>
        <p className="measure hint flex-1 basis-72">
          Cost = raise per hour x yearly hours, for a full year. Yearly hours: {view.hours}. Bonuses worked out from basic pay would rise too, and are not included.
        </p>
      </div>

      <ActionForm action={saveScenarioAction.bind(null, ids)} className="mt-7" noValidate>
        <input type="hidden" name="params" value={JSON.stringify({ plan, employerBps })} />
        <FormMessage />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72 max-w-full"><TextField name="name" label="Name this scenario" maxLength={80} autoComplete="off" /></div>
          <SubmitButton className="btn">Save scenario</SubmitButton>
        </div>
      </ActionForm>
      {scenarios.length > 0 && <Saved scenarios={scenarios} currency={currency} ids={ids} load={load} />}
    </div>
  );
}

function Figure({ name, value, note, children }: { name: string; value: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="border-t border-ink pt-2">
      <dt className="text-table text-muted">{name}</dt>
      <dd><span className="head num block text-[1.4rem] leading-tight">{value}</span><span className="num block text-table">{children} <span className="text-muted">{note}</span></span></dd>
    </div>
  );
}

function Chooser({ people, chosen, setChosen, currency, children }: { people: SimPerson[]; chosen: string[]; setChosen: (ids: string[]) => void; currency: string; children: React.ReactNode }) {
  const list = useMemo(() => [...people].sort((a, b) => a.baseTicks - b.baseTicks), [people]);
  const has = new Set(chosen);
  return (
    <div className="mt-4 space-y-4">
      <p className="measure note"><strong>Raising pay by sex can itself be unlawful.</strong> Tie each raise to a job-related reason.</p>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        {children}
        <p className="num pb-2.5">{chosen.length} of {people.length} chosen{chosen.length > 0 && <> <button type="button" className="link-btn ml-2" onClick={() => setChosen([])}>Clear</button></>}</p>
      </div>
      <div className="scroll-x max-h-72 max-w-3xl overflow-y-auto border border-rule bg-surface px-3" tabIndex={0} role="region" aria-label="Choose people">
        <table className="ledger">
          <thead><tr><th><span className="sr-only">Choose</span></th><th>Code</th><th>Job</th><th>Sex</th><th className="r">Basic pay</th><th className="r">Hourly pay</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td className="w-8">
                  <input
                    type="checkbox" aria-label={`Raise ${p.code}`} checked={has.has(p.id)} className="size-4.5 align-middle accent-primary"
                    onChange={(e) => setChosen(e.target.checked ? [...chosen, p.id] : chosen.filter((id) => id !== p.id))}
                  />
                </td>
                <td>{p.code}</td><td>{p.job}</td><td>{p.sex === "F" ? "Woman" : p.sex === "M" ? "Man" : "Other or none"}</td>
                <td className="r">{money(String(Math.round(p.baseTicks / TICKS_PER_CENT) / 100), currency)}</td>
                <td className="r">{money(String(units(p.totalTicks)), currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Saved({ scenarios, currency, ids, load }: { scenarios: ScenarioRow[]; currency: string; ids: Props["ids"]; load: (s: ScenarioRow) => void }) {
  return (
    <div className="mt-8">
      <h3>Saved scenarios</h3>
      <div className="scroll-x mt-2" tabIndex={0} role="region" aria-label="Saved scenarios">
        <table className="ledger num min-w-[44rem]">
          <thead><tr><th>Name</th><th className="r">Category gap</th><th>Result</th><th className="r">Company gap</th><th className="r">Raised</th><th className="r">Cost per year</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.id}>
                <td><strong className="block">{s.name}</strong><span className="text-muted">{planInWords(s.plan, currency)}</span></td>
                <td className="r">{shown(s.view.category)}</td>
                <td>{s.view.flagged ? "Still flagged" : "Not flagged"}</td>
                <td className="r">{shown(s.view.company)}</td>
                <td className="r">{s.view.raised}</td>
                <td className="r">{s.view.cost}{s.view.employer && <span className="block text-muted">plus {s.view.employer}</span>}</td>
                <td className="whitespace-nowrap">
                  <button type="button" className="link-btn" onClick={() => load(s)}>Open</button>
                  <form action={async () => { await deleteScenarioAction(ids, s.id); }} className="ml-4 inline"><button className="link-btn" aria-label={`Delete ${s.name}`}>Delete</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
