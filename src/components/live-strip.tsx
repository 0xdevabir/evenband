"use client";

import { useMemo, useState } from "react";
import { TICKS_PER_UNIT } from "@/engine/money";
import { floorRange, lowestFloor, simulate, type CompanyAverages, type FlagSettings, type SimWorker } from "@/engine/simulate";
import { stripAverages } from "@/engine/strip";
import { presentSimulation } from "@/report/plan";
import { money } from "@/report/present";
import { plural } from "./format";
import { BandStrip, type StripPerson } from "./band-strip";

type Person = SimWorker & { code: string; job: string };
const units = (ticks: number) => ticks / TICKS_PER_UNIT;

/** One category of the sample company, with a pay floor to drag. The same engine as the simulator in the app. */
export function LiveStrip({ people, company, settings }: { people: Person[]; company: CompanyAverages; settings: FlagSettings }) {
  const range = useMemo(() => floorRange(people), [people]);
  const answer = useMemo(() => lowestFloor(people, settings), [people, settings]);
  const [floor, setFloor] = useState(range.min);
  const move = (cents: number) => setFloor(Math.min(range.max, Math.max(range.min, Math.round(cents))));

  const result = useMemo(() => simulate(people, company, { mode: "floor", floorCents: floor }, settings), [people, company, floor, settings]);
  const view = presentSimulation(result, 0, settings.flagThresholdBps, "EUR");
  const domain = useMemo(() => [...people.map((p) => units(p.totalTicks)), range.min / 100], [people, range]);
  const before = useMemo(() => people.map((p) => units(p.totalTicks)), [people]);
  const data = useMemo(
    () => ({
      people: people.map((p): StripPerson => {
        const raise = result.raises.get(p.id) ?? 0;
        return { code: p.code, job: p.job, sex: p.sex as "F" | "M", total: units(p.totalTicks + raise), basic: units(p.baseTicks + raise), variable: units(p.varTicks) };
      }),
      averages: stripAverages(result.category, settings),
      currency: "EUR",
      summary: "One category of the sample company by hourly pay. The result is written below.",
    }),
    [people, result, settings],
  );
  const pay = money(String(floor / 100), "EUR");
  const raising = result.raises.size > 0;
  const { women, men } = result.raised;
  const who = [women && plural(women, "woman", "women"), men && plural(men, "man", "men")].filter(Boolean).join(" and ");

  return (
    <div>
      <BandStrip data={data} domain={domain} before={before} floor={{ pay: floor / 100, label: `Floor ${pay}`, onDrag: (p) => move(p * 100) }} />
      <div className="mt-2 grid items-center gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="min-w-48 flex-1">
            <span className="sr-only">Move the pay floor</span>
            <input type="range" min={range.min} max={range.max} value={floor} aria-valuetext={`${pay} an hour`} onChange={(e) => move(Number(e.target.value))} className="h-11 w-full accent-primary" />
          </label>
          {raising ? (
            <button type="button" className="btn btn-small w-40" onClick={() => move(range.min)}>Start again</button>
          ) : (
            answer !== null && <button type="button" className="btn btn-small w-40" onClick={() => move(answer)}>Find the floor</button>
          )}
        </div>
        <p className="num min-h-18 text-lg leading-snug sm:min-h-12" aria-live="polite">
          {raising ? <>With a floor of {pay} an hour, women are </> : <>Today, women are </>}
          {view.category.ok && view.category.words}.{" "}
          <strong className={view.flagged ? "text-flag" : "text-primary"}>{view.flagged ? "Flagged." : "Not flagged."}</strong>
          {raising && <> It raises {who} and costs {view.cost} a year, before employer costs.</>}
        </p>
      </div>
    </div>
  );
}
