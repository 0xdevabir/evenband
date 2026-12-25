import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, plural } from "@/components/format";
import { QuartileBars, SexMark } from "@/components/quartile-bars";
import { SettingsUsed } from "@/components/settings-used";
import { RowsDeleted } from "@/components/rows-deleted";
import { CompanyShell } from "@/components/shell";
import { otherGenderCount } from "@/engine/privacy";
import { quartileSizes } from "@/engine/quartiles";
import type { Gap } from "@/engine/types";
import { money, NOT_CALCULABLE, presentGap, share, type GapView } from "@/report/present";
import { describeSettings, QUARTILE_TIES, VARIABLE_BASE } from "@/rules/describe";
import { categoryLabel, datasetAnalysis, unscoredJobs } from "@/server/analysis";
import { requireDataset } from "@/server/guard";

export const metadata: Metadata = { title: "Measures" };

const USED_HERE = ["periodStart", "flagThresholdBps", "headlinePay", "hoursBasis", "variableBase", "quartileTies"];

export default async function MeasuresPage({ params }: PageProps<"/c/[companyId]/d/[datasetId]/measures">) {
  const { companyId, datasetId } = await params;
  const { company, dataset } = await requireDataset(companyId, datasetId);
  if (dataset.rowsDeletedAt) return <RowsDeleted company={company} dataset={dataset} current="measures" title="Measures" />;
  const { settings } = company;
  const { measures: m, excluded, categories } = datasetAnalysis(company, dataset);
  const waiting = unscoredJobs(company, dataset);
  const root = `/c/${company.id}/d/${dataset.id}`;
  const base = settings.variableBase;
  const other = base === "all" ? "recipients" : "all";
  const annualFirst = settings.headlinePay === "annual";

  const view = (gap: Gap, unit: "hour" | "period", words: string) => presentGap(gap, settings.flagThresholdBps, unit, words);
  /** Hourly and period figures for one measure, headline first. */
  const pair = (hourly: Gap, annual: Gap, at: "on average" | "at the median") => {
    const both = [
      { unit: "hour" as const, name: "Hourly pay", view: view(hourly, "hour", `per hour ${at}`) },
      { unit: "period" as const, name: "Pay in the period, not adjusted for hours", view: view(annual, "period", `in the period ${at}`) },
    ];
    return annualFirst ? both.reverse() : both;
  };
  const mean = pair(m.mean, m.annual.mean, "on average");
  const median = pair(m.median, m.annual.median, "at the median");
  const varMean = pair(m.variableMean[base], m.annual.variableMean[base], "on average");
  const varMedian = pair(m.variableMedian[base], m.annual.variableMedian[base], "at the median");
  const hero = mean[0]!.view;
  const ranked = m.counts.women + m.counts.men;
  const common = { currency: dataset.currency };

  return (
    <CompanyShell company={company} dataset={dataset} current="measures">
      <h1>Seven measures</h1>
      <p className="mt-2 text-muted">
        {formatDate(dataset.periodStart)} to {formatDate(dataset.periodEnd)}. {plural(m.counts.women, "woman", "women")}, {plural(m.counts.men, "man", "men")}.
      </p>
      <p className="head mt-6 max-w-[24ch] text-[clamp(1.9rem,1.3rem+2.6vw,3rem)] leading-[1.08]">
        {hero.ok ? `Women are ${hero.words}.` : `The pay gap is not calculable: ${NOT_CALCULABLE[hero.reason]}.`}
      </p>

      <div className="mt-10 border-t border-ink">
        <GapRow {...common} letter="a" title="Gender pay gap" views={mean}>
          <Formula kind="mean" what="total pay" views={mean} {...common} />
          <p>Each average is the mean of every person&apos;s own hourly pay. Total pay divided by total hours would give a different, wrong figure, because it counts full-time workers more.</p>
        </GapRow>
        <GapRow {...common} letter="b" title="Gap in variable pay" views={varMean}>
          <Formula kind="mean" what="variable pay" views={varMean} {...common} />
          <OtherWay base={base} other={other} view={view(m.variableMean[other], "hour", "")} />
        </GapRow>
        <GapRow {...common} letter="c" title="Median gender pay gap" views={median}>
          <Formula kind="median" what="total pay" views={median} {...common} />
          <p>The median is the middle person when everyone is sorted by pay. With an even number of people it is the mean of the middle two.</p>
        </GapRow>
        <GapRow {...common} letter="d" title="Median gap in variable pay" views={varMedian}>
          <Formula kind="median" what="variable pay" views={varMedian} {...common} />
          <OtherWay base={base} other={other} view={view(m.variableMedian[other], "hour", "")} />
        </GapRow>

        <Row letter="e" title="Who receives variable pay" note="Share of women and of men with any variable pay.">
          <Figures
            women={share(m.receiving.women.received, m.receiving.women.of)}
            men={share(m.receiving.men.received, m.receiving.men.of)}
          />
          <HowTo>
            <p className="num">Women: {m.receiving.women.received} of {m.receiving.women.of} = {share(m.receiving.women.received, m.receiving.women.of, 4)}</p>
            <p className="num">Men: {m.receiving.men.received} of {m.receiving.men.of} = {share(m.receiving.men.received, m.receiving.men.of, 4)}</p>
          </HowTo>
        </Row>

        <Row letter="f" title="Women and men in each pay quarter" note="Everyone sorted by hourly pay and cut into four equal groups." wide>
          {m.quartiles.ok ? <QuartileBars bands={m.quartiles.bands} /> : <NotCalculable reason={m.quartiles.reason} />}
          <HowTo>
            <p>
              {ranked} people split into groups of {quartileSizes(ranked).join(", ")}, lowest paid first. Places left over after dividing by 4 go to the first
              quarter, then the third, then the second. {QUARTILE_TIES[settings.quartileTies]}{settings.quartileTies === "proportional" ? ", so a count can be a fraction" : ""}.
            </p>
          </HowTo>
        </Row>

        <Row letter="g" title="Gap by category of workers" note="The mean gap again, inside each category, for total, basic and variable pay." wide>
          {waiting > 0 ? (
            <p className="note">
              {plural(waiting, "job")} {waiting === 1 ? "has" : "have"} no band yet, so categories would be incomplete.{" "}
              <Link href={`${root}/jobs`}>Score the remaining jobs</Link>
            </p>
          ) : (
            <div className="scroll-x">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Category</th><th className="r">Women</th><th className="r">Men</th><th className="r">Women&apos;s average</th>
                    <th className="r">Men&apos;s average</th><th className="r">Basic gap</th><th className="r">Variable gap</th><th className="r">Total gap</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map(({ measure: c, flag }) => {
                    const [total, basic, variable] = [c.total, c.base, c.variable].map((g) => view(g, "hour", "per hour on average")) as [GapView, GapView, GapView];
                    return (
                      <tr key={c.key}>
                        <td className="whitespace-nowrap font-semibold">{categoryLabel(dataset, c.key)}</td>
                        <td className="r">{c.nWomen}</td>
                        <td className="r">{c.nMen}</td>
                        <td className="r">{total.ok ? money(total.women, dataset.currency) : ""}</td>
                        <td className="r">{total.ok ? money(total.men, dataset.currency) : ""}</td>
                        {total.ok ? (
                          <>
                            <td className="r">{basic.ok ? basic.shown : "Not calculable"}</td>
                            <td className="r">{variable.ok ? variable.shown : "Not calculable"}</td>
                            <td className={`r whitespace-nowrap font-semibold ${flag.flagged ? "text-flag" : ""}`}>{flag.flagged && "Flagged "}{total.shown}</td>
                          </>
                        ) : (
                          <td className="r" colSpan={3}>Not calculable: {NOT_CALCULABLE[total.reason]}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <HowTo>
            <p>
              Same formula as (a), using only the people in one category. Variable pay counts: {VARIABLE_BASE[base].toLowerCase()}. Always on hourly pay.
              A gap in variable pay alone can look large because the amounts are small.
            </p>
          </HowTo>
        </Row>
      </div>

      <section className="mt-10">
        <h2>Who is left out</h2>
        <div className="measure mt-2 space-y-2">
          {excluded.length > 0 && (
            <p>
              {plural(excluded.length, "worker")} with no paid hours in the period after absence, so no hourly pay can be worked out: {excluded.slice(0, 50).map((w) => w.code).join(", ")}
              {excluded.length > 50 ? ` and ${excluded.length - 50} more` : ""}.
            </p>
          )}
          {m.counts.other > 0 && (
            <p>
              {otherGenderCount(m.counts.other, settings.minGroupSize)} of workers recorded with another gender or none. The measures compare women and men
              (Article 9(1)), and national rules decide how to treat other entries.
            </p>
          )}
          {excluded.length === 0 && m.counts.other === 0 && <p>Nobody. All {dataset.rowsTotal.toLocaleString("en-GB")} workers are in the figures.</p>}
        </div>
      </section>

      <section className="mt-10">
        <h2>Choices behind these figures</h2>
        <p className="measure mb-3 mt-2 text-muted">The Directive leaves some details open. These settings fill the gaps, and changing one changes the result.</p>
        <SettingsUsed lines={describeSettings({ ...settings, periodStart: dataset.periodStart, periodEnd: dataset.periodEnd }).filter((l) => USED_HERE.includes(l.key))} />
      </section>
    </CompanyShell>
  );
}

type Pair = { unit: "hour" | "period"; name: string; view: GapView }[];

function Row({ letter, title, note, wide, children }: { letter: string; title: string; note?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`grid gap-x-8 gap-y-3 border-b border-rule py-6 ${wide ? "" : "md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"}`}>
      <div className="flex gap-3">
        <span className="w-8 shrink-0 text-muted" title={`Article 9(1)(${letter})`}>({letter})</span>
        <div>
          <h2 className="text-[1.1rem]!">{title}</h2>
          {note && <p className="mt-0.5 text-muted">{note}</p>}
        </div>
      </div>
      <div className={`min-w-0 ${wide ? "md:pl-11" : ""}`}>{children}</div>
    </section>
  );
}

function Figures({ women, men, gap }: { women: string; men: string; gap?: string }) {
  return (
    <dl className="num grid grid-cols-3 gap-4">
      <div><dt className="text-table"><SexMark sex="F" /></dt><dd className="text-lg">{women}</dd></div>
      <div><dt className="text-table"><SexMark sex="M" /></dt><dd className="text-lg">{men}</dd></div>
      {gap && <div className="text-right"><dt className="text-table text-muted">Gap</dt><dd className="head text-xl leading-tight">{gap}</dd></div>}
    </dl>
  );
}

function GapRow({ letter, title, views, currency, children }: { letter: string; title: string; views: Pair; currency: string; children: ReactNode }) {
  const [first, second] = views as [Pair[number], Pair[number]];
  const variable = letter === "b" || letter === "d";
  const sentence = first.view.ok && (variable ? `Women's variable pay: ${first.view.words.replace(/^paid /, "")}.` : `Women are ${first.view.words}.`);
  return (
    <Row letter={letter} title={title} note={sentence}>
      {first.view.ok ? (
        <Figures women={money(first.view.women, currency)} men={money(first.view.men, currency)} gap={first.view.shown} />
      ) : (
        <NotCalculable reason={first.view.reason} />
      )}
      <p className="mt-2 text-table text-muted">
        {second.name}: {second.view.ok ? second.view.shown : `not calculable, ${NOT_CALCULABLE[second.view.reason]}`}
      </p>
      <HowTo>{children}</HowTo>
    </Row>
  );
}

const NotCalculable = ({ reason }: { reason: keyof typeof NOT_CALCULABLE }) => (
  <p><strong>Not calculable</strong>: {NOT_CALCULABLE[reason]}.</p>
);

const HowTo = ({ children }: { children: ReactNode }) => (
  <details className="mt-3">
    <summary className="text-primary">How this is worked out</summary>
    <div className="mt-2 space-y-2 border-l-3 border-edge pl-3.5">{children}</div>
  </details>
);

function Formula({ kind, what, views, currency }: { kind: "mean" | "median"; what: string; views: Pair; currency: string }) {
  const name = kind === "mean" ? "average" : "median";
  return (
    <>
      <p>(men&apos;s {name} - women&apos;s {name}) / men&apos;s {name} x 100</p>
      {views.map(({ unit, name: label, view }) => view.ok && (
        <p key={unit} className="num">
          <span className="block text-table text-muted">{label}, {what}, {plural(view.nWomen, "woman", "women")} and {plural(view.nMen, "man", "men")}</span>
          ({money(view.men, currency, 4)} - {money(view.women, currency, 4)}) / {money(view.men, currency, 4)} x 100 = <strong>{view.exact}%</strong>
        </p>
      ))}
      <p className="text-table text-muted">Shown with 4 decimals. The calculation itself is not rounded.</p>
    </>
  );
}

function OtherWay({ base, other, view }: { base: keyof typeof VARIABLE_BASE; other: keyof typeof VARIABLE_BASE; view: GapView }) {
  return (
    <p>
      Counted here: {VARIABLE_BASE[base].toLowerCase()}. The other way, {VARIABLE_BASE[other].toLowerCase()}, gives{" "}
      {view.ok ? <strong className="num">{view.exact}%</strong> : `no result, because ${NOT_CALCULABLE[view.reason]}`} on hourly pay. The Directive does not say which to use.
    </p>
  );
}
