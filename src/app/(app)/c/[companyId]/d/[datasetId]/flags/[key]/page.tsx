import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BandStrip, StripLegend } from "@/components/band-strip";
import { formatDate, plural } from "@/components/format";
import { RowsDeleted } from "@/components/rows-deleted";
import { CompanyShell } from "@/components/shell";
import { breakdown, type Breakdown, type BreakdownBy } from "@/engine/breakdown";
import { localToday } from "@/engine/dates";
import { companyAverages } from "@/engine/simulate";
import { displayGap } from "@/engine/flags";
import { TICKS_PER_UNIT } from "@/engine/money";
import { money, NOT_CALCULABLE, presentGap } from "@/report/present";
import { percentFromBps } from "@/rules/describe";
import { JOINT_ASSESSMENT_POINTS } from "@/rules/directive";
import { REPS_DISAGREE } from "@/rules/factors";
import { NO_COMPARISON, STATUS_TEXT } from "@/rules/flag-text";
import { categoryLabel, datasetAnalysis, unscoredJobs, type PaidDatasetWorker } from "@/server/analysis";
import { flagRows, stripData } from "@/server/flags";
import { listScenarios } from "@/server/scenarios";
import { requireDataset } from "@/server/guard";
import { Simulator } from "./simulator";
import { ReasonForm, RemediedForm, RemedyForm, ReopenForm, type ReviewValues } from "./review-forms";

export const metadata: Metadata = { title: "Category" };

const BY: Record<BreakdownBy, { title: string; inside: string }> = {
  location: { title: "By location", inside: "each location" },
  performance: { title: "By performance", inside: "each performance rating" },
  tenure: { title: "By length of service", inside: "each length of service" },
};

/** What EvenBand can supply for each point of a joint pay assessment. */
const POINT_SOURCE: Record<string, string> = {
  a: "In EvenBand: the counts on this page.",
  b: "In EvenBand: measure (g), basic and variable.",
  c: "In EvenBand: measure (g).",
  d: "Partly in EvenBand: the reason above. It has to be established jointly with the representatives.",
  e: "Not in EvenBand. It does not collect leave data, so this has to come from HR records.",
  f: "Partly in EvenBand: the remedy above.",
  g: "Not in EvenBand. It needs your earlier assessments.",
};

export default async function CategoryPage({ params }: PageProps<"/c/[companyId]/d/[datasetId]/flags/[key]">) {
  const { companyId, datasetId, key: rawKey } = await params;
  const { company, dataset } = await requireDataset(companyId, datasetId);
  if (dataset.rowsDeletedAt) return <RowsDeleted company={company} dataset={dataset} current="flags" title="Categories to check" />;
  const { settings } = company;
  const key = decodeURIComponent(rawKey);
  const row = unscoredJobs(company, dataset) === 0 ? flagRows(company, dataset).find((r) => r.measure.key === key) : undefined;
  if (!row) notFound();

  const { measure: m, standing, review, clearedBy } = row;
  const label = categoryLabel(dataset, key);
  const view = presentGap(m.total, settings.flagThresholdBps);
  const threshold = percentFromBps(settings.flagThresholdBps);
  const checks = (["location", "performance", "tenure"] as const).flatMap((by) => breakdown(row.workers, by, dataset.periodEnd) ?? []);
  const ids = { companyId: company.id, datasetId: dataset.id, key };
  const today = localToday();
  const values: ReviewValues = {
    factors: review?.factors ?? [], reason: review?.reason ?? "", repsView: review?.repsView ?? "", repsDate: review?.repsDate ?? "",
    ready: Boolean(review?.readyAt), remedyNote: review?.remedyNote ?? "", remedyDue: review?.remedyDue ?? "",
  };

  return (
    <CompanyShell company={company} dataset={dataset} current="flags">
      <p><Link href={`/c/${company.id}/d/${dataset.id}/flags`}>All categories</Link></p>
      <h1 className="mt-3">{view.ok ? `Women in ${label} are ${view.words}` : `${label}: no comparison`}</h1>
      <p className="mt-2">
        {standing ? <><strong className="text-flag">Flagged</strong>. {STATUS_TEXT[standing.status]}.</> : view.ok ? "Not flagged." : `Not calculable: ${NOT_CALCULABLE[view.reason]}.`}{" "}
        <span className="text-muted">{plural(m.nWomen, "woman", "women")}, {plural(m.nMen, "man", "men")}.</span>
      </p>

      <div className="mt-6"><StripLegend threshold={threshold} /></div>
      <div className="mt-3"><BandStrip data={stripData(row, label, dataset.currency, settings)} /></div>
      <details className="mt-2">
        <summary className="text-primary">Everyone in {label} as a table</summary>
        <People workers={row.workers} currency={dataset.currency} />
      </details>
      {!view.ok && view.reason !== "male_reference_zero" && <p className="measure note mt-6">{NO_COMPARISON}</p>}

      {view.ok && (
        <section className="mt-12">
          <h2>Does something explain it?</h2>
          <p className="measure mt-1.5 text-muted">
            The gap again, inside smaller groups. If it shrinks inside every group, the factor may be behind it. This is a check, not proof, and small groups
            swing a lot.
          </p>
          {checks.length === 0 ? (
            <p className="measure note mt-4">This file has no location, performance or start date column, so there is nothing to compare. Import the file again with one of them to use this check.</p>
          ) : (
            <div className="mt-5 grid gap-x-10 gap-y-8 xl:grid-cols-2">
              {checks.map((c) => <Check key={c.by} check={c} whole={view.shown} thresholdBps={settings.flagThresholdBps} />)}
            </div>
          )}
        </section>
      )}

      {standing && (
        <>
          <section className="mt-12 border-t border-ink pt-6">
            <h2>Record the reason</h2>
            <p className="measure mb-5 mt-1.5 text-muted">
              Article 10 asks for objective, gender-neutral criteria. EvenBand stores your reason and does not judge whether it is good enough.
            </p>
            {standing.repsDisagree && <p className="measure note note-flag mb-5">{REPS_DISAGREE}</p>}
            <ReasonForm ids={ids} values={values} today={today} />
          </section>

          <section className="mt-12 border-t border-ink pt-6" id="simulator">
            <h2>Try a raise</h2>
            <p className="measure mb-5 mt-1.5 text-muted">
              See what a raise does to the gap and what it costs. A floor applies to women and men alike. Nothing here changes your data.
            </p>
            <Simulator
              ids={ids} label={label} currency={dataset.currency} scenarios={listScenarios(company, dataset, key)}
              company={companyAverages(datasetAnalysis(company, dataset).paid)}
              settings={{ flagThresholdBps: settings.flagThresholdBps, flagBasis: settings.flagBasis, flagDirection: settings.flagDirection }}
              people={row.workers.map((w) => ({
                id: w.id, sex: w.sex, code: w.code, job: w.jobTitle, baseTicks: w.baseTicks, varTicks: w.varTicks, totalTicks: w.totalTicks,
                hoursHundredths: w.hoursHundredths, yearlyHoursHundredths: w.yearlyHoursHundredths,
              }))}
            />
          </section>

          <section className="mt-12 border-t border-ink pt-6">
            <h2>Or remedy it</h2>
            <div className="measure mb-5 mt-1.5 space-y-2">
              <p className="text-muted">
                The remedy has to be in place within {settings.remedyMonths} months of the date you submit the report.
              </p>
              <p>
                {standing.deadline === null
                  ? "No submission date is recorded yet, so the last day is not known. Record the date on the report once it is submitted."
                  : `${standing.deadlinePassed ? "That time ended on" : "Last day:"} ${formatDate(standing.deadline)}.`}
              </p>
            </div>
            {review?.remediedAt ? (
              <div className="measure note note-good space-y-3">
                <p><strong>Recorded as remedied on {formatDate(review.remediedAt)}.</strong> {review.remediedNote}</p>
                <ReopenForm ids={ids} />
              </div>
            ) : clearedBy ? (
              <p className="measure note note-good">
                <strong>No longer flagged in {clearedBy.label}</strong>, imported on {formatDate(clearedBy.on)}. That counts as remedied from that date.
              </p>
            ) : (
              <>
                <RemedyForm ids={ids} values={values} />
                {review?.remedyNote && (
                  <details className="mt-6">
                    <summary className="text-primary">The remedy is done</summary>
                    <div className="mt-4"><RemediedForm ids={ids} today={today} /></div>
                  </details>
                )}
              </>
            )}
          </section>

          <section className="mt-12 border-t border-ink pt-6">
            <h2>If neither happens: joint pay assessment</h2>
            <p className="measure mb-4 mt-1.5 text-muted">
              Article 10(1) asks for one, together with workers&apos; representatives, when the gap is {threshold} or more, has no objective reason and is not remedied
              in time. Article 10(2) lists what it covers. EvenBand does not run the assessment, and collects no data on pay after parental leave.
            </p>
            <ul className="measure">
              {JOINT_ASSESSMENT_POINTS.map((p) => (
                <li key={p.key} className="flex gap-3 border-b border-rule py-3">
                  <span className="text-muted">({p.key})</span>
                  <span>{p.text} <span className="block text-table text-muted">{POINT_SOURCE[p.key]}</span></span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {!standing && view.ok && <p className="measure note mt-10">This category is not flagged, so it needs no reason or remedy under Article 10.</p>}
    </CompanyShell>
  );
}

function Check({ check, whole, thresholdBps }: { check: Breakdown; whole: string; thresholdBps: number }) {
  const { range } = check;
  const show = (g: NonNullable<typeof range>["low"]) => displayGap(g, thresholdBps);
  const text = range && (show(range.low) === show(range.high) ? show(range.low) : `${show(range.low)} to ${show(range.high)}`);
  return (
    <div>
      <h3>{BY[check.by].title}</h3>
      <p className="num mt-1">{text ? <>Inside {BY[check.by].inside}: <strong>{text}</strong>. Whole category: {whole}.</> : "No group has both women and men in it."}</p>
      <div className="scroll-x mt-2">
        <table className="ledger">
          <thead><tr><th>Group</th><th className="r">Women</th><th className="r">Men</th><th className="r">Gap</th></tr></thead>
          <tbody>
            {check.groups.map((g) => (
              <tr key={g.key}>
                <td>{g.key}</td><td className="r">{g.nWomen}</td><td className="r">{g.nMen}</td>
                <td className="r">{g.gap.ok ? show(g.gap.gap) : "No comparison"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function People({ workers, currency }: { workers: PaidDatasetWorker[]; currency: string }) {
  const amount = (ticks: number) => money(String(ticks / TICKS_PER_UNIT), currency);
  const has = { location: workers.some((w) => w.location), performance: workers.some((w) => w.performance), startDate: workers.some((w) => w.startDate) };
  return (
    <div className="scroll-x mt-3 max-h-[32rem] overflow-y-auto" tabIndex={0} role="region" aria-label="People in this category">
      <table className="ledger whitespace-nowrap">
        <thead>
          <tr>
            <th>Code</th><th>Job</th><th>Sex</th><th className="r">Hourly pay</th><th className="r">Basic</th><th className="r">Variable</th>
            {has.location && <th>Location</th>}{has.performance && <th>Performance</th>}{has.startDate && <th>Started</th>}
          </tr>
        </thead>
        <tbody>
          {[...workers].sort((a, b) => b.totalTicks - a.totalTicks).map((w) => (
            <tr key={w.id}>
              <td>{w.code}</td><td>{w.jobTitle}</td><td>{w.sex === "F" ? "Woman" : w.sex === "M" ? "Man" : "Other or none"}</td>
              <td className="r font-semibold">{amount(w.totalTicks)}</td><td className="r">{amount(w.baseTicks)}</td><td className="r">{amount(w.varTicks)}</td>
              {has.location && <td>{w.location}</td>}{has.performance && <td>{w.performance}</td>}{has.startDate && <td>{w.startDate && formatDate(w.startDate)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
