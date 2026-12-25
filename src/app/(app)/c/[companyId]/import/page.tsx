import type { Metadata } from "next";
import Link from "next/link";
import { CompanyShell } from "@/components/shell";
import { listDatasets } from "@/server/companies";
import { requireCompany } from "@/server/guard";
import { ImportFlow } from "./import-flow";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage({ params }: PageProps<"/c/[companyId]/import">) {
  const { user, company } = await requireCompany((await params).companyId);
  const latest = listDatasets(company.id)[0] ?? null;
  return (
    <CompanyShell company={company} dataset={latest} current="import">
      <h1>Import a payroll file</h1>
      {user.isDemo ? (
        <p className="measure mt-4">
          Imports are switched off in the sample workspace, which is deleted after 24 hours.{" "}
          <Link href="/signup">Create an account</Link> to import your own file.
        </p>
      ) : (
        <ImportFlow
          companyId={company.id}
          periodStart={company.settings.periodStart}
          periodEnd={company.settings.periodEnd}
          retentionDays={company.settings.retentionDays}
        />
      )}
    </CompanyShell>
  );
}
