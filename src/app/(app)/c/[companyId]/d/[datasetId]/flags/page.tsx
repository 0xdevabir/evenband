import type { Metadata } from "next";
import Link from "next/link";
import { BandStrip, StripLegend } from "@/components/band-strip";
import { formatDate, plural } from "@/components/format";
import { RowsDeleted } from "@/components/rows-deleted";
import { CompanyShell } from "@/components/shell";
import { disclosure, otherGenderCount } from "@/engine/privacy";
import { money, NOT_CALCULABLE, presentGap } from "@/report/present";
import { percentFromBps } from "@/rules/describe";
import { NO_COMPARISON, SMALL_GROUP_TEXT, STATUS_TEXT } from "@/rules/flag-text";
import { categoryLabel, unscoredJobs } from "@/server/analysis";
import { boardOrder, flagRows, stripData } from "@/server/flags";
import { requireDataset } from "@/server/guard";

export const metadata: Metadata = { title: "Flags" };

const PART = { base: "basic pay", variable: "variable pay" } as const;

export default async function FlagsPage({ params }: PageProps<"/c/[companyId]/d/[datasetId]/flags">) {
  const { companyId, datasetId } = await params;
  const { company, dataset } = await requireDataset(companyId, datasetId);
  if (dataset.rowsDeletedAt) return <RowsDeleted company={company} dataset={dataset} current="flags" title="Categories to check" />;
  const { settings } = company;
  const threshold = percentFromBps(settings.flagThresholdBps);
  const waiting = unscoredJobs(company, dataset);

  if (waiting > 0) {
    return (
      <CompanyShell company={company} dataset={dataset} current="flags">
        <h1>Categories to check</h1>
        <p className="measure note mt-6">
          {plural(waiting, "job")} {waiting === 1 ? "has" : "have"} no band yet, so categories would be incomplete and a flag could be wrong.{" "}
          <Link href={`/c/${company.id}/d/${dataset.id}/jobs`}>Score the remaining jobs</Link>
        </p>
      </CompanyShell>
    );
  }

  const rows = boardOrder(flagRows(company, dataset)).map((row) => {
    const label = categoryLabel(dataset, row.measure.key);
    return { ...row, label, strip: stripData(row, label, dataset.currency, settings), view: presentGap(row.measure.total, settings.flagThresholdBps) };
  });
  const flagged = rows.filter((r) => r.flag.flagged).length;
  const domain = rows.flatMap((r) => r.strip.people.map((p) => p.total));

  return (
    <CompanyShell company={company} dataset={dataset} current="flags">
      <h1>{flagged === 0 ? `No category has a gap of ${threshold} or more` : `${flagged} of ${plural(rows.length, "category", "categories")} ${flagged === 1 ? "has" : "have"} a gap of ${threshold} or more`}</h1>
      <p className="measure mt-3 text-muted">
        Under Article 10, a gap of {threshold} or more needs a reason on objective, gender-neutral criteria, or a remedy within {settings.remedyMonths} months of the
        report. Exactly {threshold} counts. {settings.flagDirection === "either" ? "A gap in either direction counts." : "Your setting flags only lower pay for women."}
      </p>
      <div className="mt-6"><StripLegend threshold={threshold} /></div>
      <p className="mt-1.5 text-table text-muted">Hourly pay runs left to right on one scale for every category. Equal distances are equal percentages. Point at or tap a mark to see that person.</p>

      <div className="mt-6 border-t border-ink">
        {rows.map((row) => {
          const { measure: m, flag, standing, view, label } = row;
          const rule = disclosure(m.nWomen, m.nMen, settings);
          return (
            <section key={m.key} className="border-b border-rule py-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2><Link href={`/c/${company.id}/d/${dataset.id}/flags/${encodeURIComponent(m.key)}`}>{label}</Link></h2>
                <p>
                  {standing ? (
                    <><strong className="text-flag">Flagged</strong>. {STATUS_TEXT[standing.status]}{standing.repsDisagree && ", representatives did not agree"}</>
                  ) : view.ok ? "Not flagged" : "No comparison"}
                </p>
              </div>
              <p className="num mt-1">
                {view.ok ? `Women are ${view.words}: ${money(view.women, dataset.currency)} against ${money(view.men, dataset.currency)}.` : `Not calculable: ${NOT_CALCULABLE[view.reason]}.`}{" "}
                <span className="text-muted">{plural(m.nWomen, "woman", "women")}, {plural(m.nMen, "man", "men")}.</span>
              </p>
              {standing?.deadline && (
                <p className="mt-1">{standing.deadlinePassed ? "The time to remedy ended on" : "Remedy or reason due by"} {formatDate(standing.deadline)}.</p>
              )}
              <div className="mt-3"><BandStrip data={row.strip} domain={domain} /></div>
              <div className="measure space-y-2 text-table">
                {!view.ok && view.reason !== "male_reference_zero" && <p className="note">{NO_COMPARISON}</p>}
                {flag.flagged && !flag.reached.total && (
                  <p className="note">Total pay is under {threshold}. Your settings also test basic and variable pay, and {(["base", "variable"] as const).filter((p) => flag.reached[p]).map((p) => PART[p]).join(" and ")} reaches it.</p>
                )}
                {flag.watch.length > 0 && (
                  <p className="note">
                    <strong>Watch:</strong> total pay is under {threshold}, but {flag.watch.map((part) => {
                      const v = presentGap(m[part], settings.flagThresholdBps);
                      return `${PART[part]} alone shows ${v.ok ? v.shown : ""}`;
                    }).join(" and ")}.
                  </p>
                )}
                {rule !== "show" && <p className="note"><strong>Small group.</strong> {SMALL_GROUP_TEXT[rule]}{rule === "blocked" && <> <Link href={`/c/${company.id}/settings#small-groups`}>Choose the rule</Link></>}</p>}
                {m.nOther > 0 && <p className="note">Not drawn: {otherGenderCount(m.nOther, settings.minGroupSize)} of workers recorded with another gender or none.</p>}
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-10">
        <h2>The same figures as a table</h2>
        <div className="scroll-x mt-3">
          <table className="ledger">
            <thead>
              <tr><th>Category</th><th className="r">Women</th><th className="r">Men</th><th className="r">Women&apos;s average</th><th className="r">Men&apos;s average</th><th className="r">Gap</th><th>Flag</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map(({ measure: m, label, view, flag, standing }) => (
                <tr key={m.key}>
                  <td className="whitespace-nowrap font-semibold">{label}</td>
                  <td className="r">{m.nWomen}</td>
                  <td className="r">{m.nMen}</td>
                  <td className="r">{view.ok ? money(view.women, dataset.currency) : ""}</td>
                  <td className="r">{view.ok ? money(view.men, dataset.currency) : ""}</td>
                  <td className="r">{view.ok ? view.shown : "Not calculable"}</td>
                  <td className={flag.flagged ? "font-semibold text-flag" : ""}>{flag.flagged ? "Flagged" : view.ok ? "Not flagged" : "No comparison"}</td>
                  <td>{standing ? STATUS_TEXT[standing.status] : flag.watch.length ? "Watch" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </CompanyShell>
  );
}
