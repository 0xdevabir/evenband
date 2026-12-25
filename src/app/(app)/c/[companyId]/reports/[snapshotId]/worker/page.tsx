import type { Metadata } from "next";
import Link from "next/link";
import { EvenScale, scaleMax } from "@/components/even-scale";
import { formatDate } from "@/components/format";
import { PrintButton } from "@/components/print-button";
import { SheetFoot, SheetHead } from "@/components/report-sheet";
import { CompanyShell } from "@/components/shell";
import { NOT_CALCULABLE } from "@/report/present";
import { workerVersion } from "@/report/snapshot";
import { RESTRICTED_TEXT, RULE_NOT_CHOSEN_TEXT } from "@/rules/privacy";
import { listDatasets, ownedDataset } from "@/server/companies";
import { requireSnapshot } from "@/server/guard";

export const metadata: Metadata = { title: "Pay gap report for workers" };

export default async function WorkerPage({ params }: PageProps<"/c/[companyId]/reports/[snapshotId]/worker">) {
  const ids = await params;
  const { company, snapshot: s } = await requireSnapshot(ids.companyId, ids.snapshotId);
  const dataset = (s.datasetId && ownedDataset(company, s.datasetId)) || listDatasets(company.id)[0] || null;
  const v = workerVersion(s.payload);
  const back = <Link className="btn" href={`/c/${company.id}/reports/${s.id}`}>Back to the full report</Link>;

  if (v.blocked)
    return (
      <CompanyShell company={company} dataset={dataset} current="report">
        <h1>The version for workers is blocked</h1>
        <div className="measure mt-4 space-y-4">
          <p>{RULE_NOT_CHOSEN_TEXT}</p>
          <p>This concerns {v.categories.join(", ")}, where so few women or men work that a figure could show what one person earns.</p>
          <p>A saved report keeps the settings it was saved with. After choosing the rule, save a new report.</p>
          <p className="flex flex-wrap gap-3"><Link className="btn btn-main" href={`/c/${company.id}/settings#small-groups`}>Choose the rule</Link>{back}</p>
        </div>
      </CompanyShell>
    );

  const threshold = s.payload.thresholdBps;
  const max = scaleMax(v.rows.flatMap((r) => (r.kind === "gaps" ? [r.percent] : [])), threshold);
  return (
    <CompanyShell company={company} dataset={dataset} current="report">
      <div className="no-print mb-8 max-w-[56rem]">
        {v.warn.length > 0 && (
          <p className="note note-flag mb-5">
            <strong>Read this before you hand it out.</strong> In {v.warn.join(", ")} so few women or men work that people may guess what one person earns.
            The gaps are shown because your setting says national law does not let you hold them back.
          </p>
        )}
        <div className="flex flex-wrap gap-3"><PrintButton />{back}</div>
      </div>

      <article className="sheet">
        <SheetHead
          title="Pay gap by category of workers"
          sample={v.isSample}
          lines={<><p className="head text-lg">{v.company}</p><p className="mt-1">Reference period {formatDate(v.periodStart)} to {formatDate(v.periodEnd)}</p></>}
        />
        <div className="measure mt-6 space-y-3">
          <p>
            This table compares the average hourly pay of women and men who do the same work or work of equal value. A gap of 4% means women are paid 4% less than men on average.
            A minus sign means women are paid more.
          </p>
          <p>
            In the drawing, the upright line is the men&apos;s average and the dot is the women&apos;s average. The shaded band is {threshold / 100}% on each side.
          </p>
        </div>
        <div className="scroll-x mt-6">
          <table className="ledger">
            <thead><tr><th>Category</th><th className="r">Basic pay</th><th className="r">Variable pay</th><th className="r">Total pay</th><th className="w-48">Total pay drawn</th></tr></thead>
            <tbody>
              {v.rows.map((r) => (
                <tr key={r.label}>
                  <td className="font-semibold">{r.label}</td>
                  {r.kind === "gaps" ? (
                    <>
                      <td className="r whitespace-nowrap">{r.basic}</td><td className="r whitespace-nowrap">{r.variable}</td><td className="r whitespace-nowrap font-semibold">{r.total}</td>
                      <td className="align-middle!"><EvenScale percent={r.percent} thresholdBps={threshold} max={max} /></td>
                    </>
                  ) : (
                    <td colSpan={4}>{r.kind === "restricted" ? RESTRICTED_TEXT : `Not calculable: ${NOT_CALCULABLE[r.reason]}.`}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className="measure mt-8">
          <h2>What you can ask for</h2>
          <p className="mt-2">
            You can ask for your own pay level and the average pay levels of women and of men in your category, in writing (Article 7). You can also ask for more detail about the figures
            above and get a substantiated reply (Article 9(10)). You can ask yourself, through your workers&apos; representatives or through an equality body.
          </p>
        </section>
        <SheetFoot />
      </article>
    </CompanyShell>
  );
}
