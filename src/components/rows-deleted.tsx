import Link from "next/link";
import type { Company, Dataset } from "@/server/companies";
import { formatDate } from "./format";
import { CompanyShell } from "./shell";

/** Stands in for the working pages of a file whose pay rows are gone. */
export function RowsDeleted({ company, dataset, current, title }: { company: Company; dataset: Dataset; current: "group" | "measures" | "flags"; title: string }) {
  return (
    <CompanyShell company={company} dataset={dataset} current={current}>
      <h1>{title}</h1>
      <div className="measure mt-4 space-y-4">
        <p>
          The pay rows of the file The pay rows of {dataset.label} were deletedquot;{dataset.label}The pay rows of {dataset.label} were deletedquot; were deleted on {formatDate(dataset.rowsDeletedAt!)}, so there is nothing left to work out here.
          Reports you saved before that date are still complete.
        </p>
        <p className="flex flex-wrap gap-3">
          <Link className="btn btn-main" href={`/c/${company.id}/d/${dataset.id}/report`}>See saved reports</Link>
          <Link className="btn" href={`/c/${company.id}/import`}>Import a payroll file</Link>
        </p>
      </div>
    </CompanyShell>
  );
}
