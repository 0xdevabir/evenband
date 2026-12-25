import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { formatDate, plural } from "@/components/format";
import { SavedReports } from "@/components/saved-reports";
import { CompanyShell } from "@/components/shell";
import { disclosure } from "@/engine/privacy";
import { REPORT_CHECKLIST } from "@/rules/directive";
import { RULE_NOT_CHOSEN_TEXT } from "@/rules/privacy";
import { categoryLabel, unscoredJobs } from "@/server/analysis";
import { flagRows } from "@/server/flags";
import { requireDataset } from "@/server/guard";
import { listSnapshots } from "@/server/reports";
import { saveReportAction } from "./actions";

export const metadata: Metadata = { title: "Report" };

export default async function ReportPage({ params }: PageProps<"/c/[companyId]/d/[datasetId]/report">) {
  const { companyId, datasetId } = await params;
  const { company, dataset } = await requireDataset(companyId, datasetId);
  const root = `/c/${company.id}/d/${dataset.id}`;
  const waiting = unscoredJobs(company, dataset);
  const deleted = dataset.rowsDeletedAt;
  const rows = waiting || deleted ? [] : flagRows(company, dataset);
  const open = rows.filter((r) => r.standing && !r.standing.settled);
  const blocked = rows.filter((r) => r.measure.total.ok && disclosure(r.measure.nWomen, r.measure.nMen, company.settings) === "blocked");
  const saved = listSnapshots(company.id).filter((s) => s.datasetId === dataset.id);

  return (
    <CompanyShell company={company} dataset={dataset} current="report">
      <h1>Report</h1>
      <p className="measure mt-3">
        Saving a report freezes the seven measures, the categories, the recorded reasons and every setting as they are now.
        Later changes do not reach a saved report. It holds no worker codes.
      </p>

      <section className="mt-8">
        <h2>Before you save</h2>
        {deleted ? (
          <p className="note mt-3">The pay rows for this file were deleted on {formatDate(deleted)}, so no new report can be made from it. Saved reports stay below.</p>
        ) : waiting > 0 ? (
          <p className="note mt-3">
            {plural(waiting, "job")} {waiting === 1 ? "has" : "have"} no band yet, so measure (g) would be incomplete. <Link href={`${root}/jobs`}>Score the remaining jobs</Link>
          </p>
        ) : (
          <>
            <ul className="measure mt-3 space-y-4">
              <li>
                {open.length === 0 ? (
                  <p>No flagged category is waiting for a reason or a remedy.</p>
                ) : (
                  <p>
                    {plural(open.length, "flagged category", "flagged categories")} without a settled reason or remedy:{" "}
                    {open.map((r, i) => (
                      <span key={r.measure.key}>
                        {i > 0 && ", "}
                        <Link href={`${root}/flags/${encodeURIComponent(r.measure.key)}`}>{categoryLabel(dataset, r.measure.key)}</Link>
                      </span>
                    ))}
                    . You can still save. The report says &quot;Needs review&quot; there.
                  </p>
                )}
              </li>
              {blocked.length > 0 && (
                <li>
                  <p>
                    The version for workers will be blocked because of {blocked.map((r) => categoryLabel(dataset, r.measure.key)).join(", ")}, where fewer than{" "}
                    {company.settings.minGroupSize} women or men work. {RULE_NOT_CHOSEN_TEXT} <Link href={`/c/${company.id}/settings#small-groups`}>Choose the rule</Link>
                  </p>
                </li>
              )}
            </ul>
            <ActionForm action={saveReportAction.bind(null, { companyId: company.id, datasetId: dataset.id })} className="mt-6">
              <FormMessage />
              <SubmitButton busy="Saving the report...">Save report</SubmitButton>
            </ActionForm>
          </>
        )}
      </section>

      <section className="mt-12">
        <h2>Saved reports from this file</h2>
        <SavedReports companyId={company.id} remedyMonths={company.settings.remedyMonths} snapshots={saved} />
      </section>

      <section className="mt-12">
        <h2>What else has to happen</h2>
        <dl className="measure mt-3 divide-y divide-rule border-y border-rule">
          {REPORT_CHECKLIST.map((item) => (
            <div key={item.article} className="grid gap-x-6 py-3 sm:grid-cols-[7.5rem_1fr]">
              <dt className="font-semibold">{item.article}</dt>
              <dd>{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </CompanyShell>
  );
}
