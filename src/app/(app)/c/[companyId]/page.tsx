import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, plural } from "@/components/format";
import { CountryNoteBlock, ReportingLine } from "@/components/scope-notes";
import { CompanyShell } from "@/components/shell";
import { SavedReports } from "@/components/saved-reports";
import { countryName } from "@/rules/countries";
import { listDatasets } from "@/server/companies";
import { requireCompany } from "@/server/guard";
import { listSnapshots } from "@/server/reports";
import { openRequests } from "@/server/requests";

export const metadata: Metadata = { title: "Overview" };

export default async function Dashboard({ params }: PageProps<"/c/[companyId]">) {
  const { company } = await requireCompany((await params).companyId);
  const datasets = listDatasets(company.id);
  const requests = openRequests(company);
  return (
    <CompanyShell company={company} dataset={datasets[0] ?? null} current="overview">
      <h1>{company.name}</h1>
      <p className="mt-2 text-muted">{countryName(company.country)}, {company.headcount.toLocaleString("en-GB")} workers</p>
      <section className="mt-8">
        <h2>Imports</h2>
        {datasets.length === 0 ? (
          <div className="measure mt-3">
            <p>Start with one payroll export for the reporting period, saved as CSV.</p>
            <Link className="btn btn-main mt-4" href={`/c/${company.id}/import`}>Import a payroll file</Link>
          </div>
        ) : (
          <div className="scroll-x mt-3">
            <table className="ledger">
              <thead><tr><th>Name</th><th>Period</th><th className="r">Workers</th><th>Pay rows deleted on</th></tr></thead>
              <tbody>
                {datasets.map((d) => (
                  <tr key={d.id}>
                    <td className="font-semibold"><Link href={`/c/${company.id}/d/${d.id}/${d.rowsDeletedAt ? "report" : "measures"}`}>{d.label}</Link></td>
                    <td>{formatDate(d.periodStart)} to {formatDate(d.periodEnd)}</td>
                    <td className="r">{d.rowsTotal}</td>
                    <td>{d.rowsDeletedAt ? `${formatDate(d.rowsDeletedAt)}, done` : formatDate(d.deleteRowsAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="mt-10">
        <h2>Saved reports</h2>
        <SavedReports companyId={company.id} remedyMonths={company.settings.remedyMonths} snapshots={listSnapshots(company.id)} />
      </section>
      <section className="measure mt-10">
        <h2>Information requests</h2>
        <p className="mt-3">
          {requests.open === 0 ? "No request is waiting for a reply." : `${plural(requests.open, "request")} waiting for a reply${requests.overdue ? `, ${requests.overdue} overdue` : ""}.`}{" "}
          <Link href={`/c/${company.id}/requests`}>Open the log</Link>
        </p>
      </section>
      <section className="measure mt-10">
        <h2>When a report may be due</h2>
        <div className="mt-3"><ReportingLine headcount={company.headcount} /></div>
        <div className="mt-6"><CountryNoteBlock country={company.country} /></div>
      </section>
    </CompanyShell>
  );
}
