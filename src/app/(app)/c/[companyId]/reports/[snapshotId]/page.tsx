import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { formatDate, plural } from "@/components/format";
import { PrintButton } from "@/components/print-button";
import { ReportSheet } from "@/components/report-sheet";
import { CompanyShell } from "@/components/shell";
import { addMonths, localToday } from "@/engine/dates";
import { listDatasets, ownedDataset } from "@/server/companies";
import { requireSnapshot } from "@/server/guard";
import { confirmAction, deleteReportAction, submittedAction } from "./actions";

export const metadata: Metadata = { title: "Pay gap report" };

export default async function SnapshotPage({ params }: PageProps<"/c/[companyId]/reports/[snapshotId]">) {
  const ids = await params;
  const { company, snapshot: s } = await requireSnapshot(ids.companyId, ids.snapshotId);
  const dataset = (s.datasetId && ownedDataset(company, s.datasetId)) || listDatasets(company.id)[0] || null;
  const months = s.payload.remedyMonths;
  const remedyBy = s.submittedOn && addMonths(s.submittedOn, months);
  const today = localToday();

  return (
    <CompanyShell company={company} dataset={dataset} current="report">
      <div className="no-print mb-8 max-w-[56rem]">
        <div className="flex flex-wrap items-center gap-3">
          <PrintButton />
          <Link className="btn" href={`/c/${company.id}/reports/${s.id}/worker`}>Version for workers</Link>
          <a className="btn" href={`/api/c/${company.id}/reports/${s.id}/measures.csv`} download>Download measures as CSV</a>
        </div>
        <p className="hint mt-3">Printed and downloaded copies are yours to store and delete. This version is for management and the national authority.</p>

        <div className="mt-6 grid gap-x-10 gap-y-6 border-y border-rule py-5 md:grid-cols-2">
          <details>
            <summary className="font-semibold">{s.confirmedBy ? `Confirmed by ${s.confirmedBy}` : "Record management's confirmation"}</summary>
            <ActionForm action={confirmAction.bind(null, ids)} className="mt-4 space-y-4">
              <FormMessage />
              <TextField name="confirmedBy" label="Name" autoComplete="off" defaultValue={s.confirmedBy ?? ""} maxLength={120} />
              <TextField name="confirmedAt" label="Date" type="date" max={today} defaultValue={s.confirmedAt ?? today} />
              <SubmitButton className="btn">Save confirmation</SubmitButton>
            </ActionForm>
          </details>
          <details>
            <summary className="font-semibold">{s.submittedOn ? `Submitted on ${formatDate(s.submittedOn)}` : "Record the submission date"}</summary>
            <ActionForm action={submittedAction.bind(null, ids)} className="mt-4 space-y-4">
              <FormMessage />
              <TextField name="submittedOn" label="Submitted to the authority on" type="date" max={today} defaultValue={s.submittedOn ?? today} />
              <SubmitButton className="btn">Save date</SubmitButton>
            </ActionForm>
          </details>
          {remedyBy && (
            <p className="md:col-span-2">
              Flagged gaps without a justified reason are to be remedied by <strong>{formatDate(remedyBy)}</strong>, {plural(months, "month")} after submission (Article 10(1)(c)).
            </p>
          )}
        </div>
      </div>

      <ReportSheet title={s.title} payload={s.payload} confirmedBy={s.confirmedBy} confirmedAt={s.confirmedAt} submittedOn={s.submittedOn} remedyBy={remedyBy} />

      <ActionForm action={deleteReportAction.bind(null, ids)} confirmText="Delete this saved report? This cannot be undone." className="no-print mt-8">
        <SubmitButton className="btn btn-danger" busy="Deleting...">Delete this report</SubmitButton>
      </ActionForm>
    </CompanyShell>
  );
}
