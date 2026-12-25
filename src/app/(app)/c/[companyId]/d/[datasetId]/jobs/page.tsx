import type { Metadata } from "next";
import { RowsDeleted } from "@/components/rows-deleted";
import { CompanyShell } from "@/components/shell";
import { EIGE_URL } from "@/rules/criteria";
import { datasetJobs, fileCategories } from "@/server/analysis";
import { requireDataset } from "@/server/guard";
import { JobsForm } from "./jobs-form";

export const metadata: Metadata = { title: "Group jobs" };

export default async function JobsPage({ params }: PageProps<"/c/[companyId]/d/[datasetId]/jobs">) {
  const { companyId, datasetId } = await params;
  const { company, dataset } = await requireDataset(companyId, datasetId);
  if (dataset.rowsDeletedAt) return <RowsDeleted company={company} dataset={dataset} current="group" title="Group jobs" />;
  const { criteriaWeights, weightsReason, bandWidth } = company.settings;
  return (
    <CompanyShell company={company} dataset={dataset} current="group">
      <h1>Group jobs of equal value</h1>
      {dataset.categorySource === "file" ? (
        <FileCategories categories={fileCategories(dataset.id)} note={dataset.categoryNote} />
      ) : (
        <>
          <p className="measure mt-3">
            Score each job on the four criteria in Article 4(4). Jobs with similar points form a band, and pay is then compared inside each band.
            Score the job, not the person who does it. Pay and gender are left out of this page on purpose.
          </p>
          <p className="measure mt-3 text-muted">
            The criteria come from the Directive. The levels, points and band width are EvenBand&apos;s, so agree them with workers&apos;
            representatives where you have them. This is a first pass: for a full method see the{" "}
            <a href={EIGE_URL} rel="noreferrer">EIGE job evaluation guidelines</a>.
          </p>
          <JobsForm
            companyId={company.id}
            datasetId={dataset.id}
            initial={{
              weights: criteriaWeights,
              weightsReason,
              bandWidth,
              jobs: datasetJobs(dataset.id).map((j) => ({
                id: j.id, title: j.title, skills: j.skills, effort: j.effort, responsibility: j.responsibility,
                conditions: j.conditions, overrideBand: j.overrideBand, overrideReason: j.overrideReason ?? "",
              })),
            }}
          />
        </>
      )}
    </CompanyShell>
  );
}

function FileCategories({ categories, note }: { categories: { key: string; titles: string[] }[]; note: string | null }) {
  return (
    <>
      <p className="measure mt-3">
        Your file already has a category for each worker, so EvenBand uses those as they are. Categories must follow skills, effort,
        responsibility and working conditions (Article 4(4)). To score jobs here instead, import the file again and leave the category column out.
      </p>
      <h2 className="mt-8">How the categories were decided</h2>
      <p className="measure mt-2">{note || "Nothing was written down at import."}</p>
      <h2 className="mt-8">Categories</h2>
      <div className="scroll-x mt-2">
        <table className="ledger">
          <thead><tr><th>Category</th><th>Job titles</th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.key}><td className="font-semibold">{c.key}</td><td>{c.titles.join(", ")}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
