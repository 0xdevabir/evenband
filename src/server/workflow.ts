import "server-only";
import { plural } from "@/components/format";
import { unscoredJobs } from "./analysis";
import type { Company, Dataset } from "./companies";
import { flagRows } from "./flags";
import { listSnapshots } from "./reports";

export type StepKey = "import" | "group" | "measures" | "flags" | "report";
export interface Step {
  key: StepKey;
  label: string;
  /** What the rail says under the label. */
  state: string;
  done: boolean;
  href: string | null;
}

export function workflowSteps(company: Company, dataset: Dataset | null): Step[] {
  const root = `/c/${company.id}`;
  const gone = Boolean(dataset?.rowsDeletedAt);
  const page = (name: string) => (dataset ? `${root}/d/${dataset.id}/${name}` : null);
  const unscored = dataset ? unscoredJobs(company, dataset) : 0;
  const standings = dataset && !gone && unscored === 0 ? flagRows(company, dataset).flatMap((r) => r.standing ?? []) : [];
  const flags = { total: standings.length, settled: standings.filter((s) => s.settled).length };
  const reports = dataset ? listSnapshots(company.id).filter((s) => s.datasetId === dataset.id) : [];
  return [
    {
      key: "import",
      label: "Import",
      state: !dataset ? "No file yet" : gone ? "Pay rows deleted" : plural(dataset.rowsTotal, "worker"),
      done: Boolean(dataset),
      href: `${root}/import`,
    },
    {
      key: "group",
      label: "Group",
      state: !dataset ? "Needs a file" : dataset.categorySource === "file" ? "From your file" : unscored ? `${plural(unscored, "job")} to score` : "All jobs scored",
      done: Boolean(dataset) && unscored === 0,
      href: page("jobs"),
    },
    {
      key: "measures",
      label: "Measures",
      state: !dataset ? "Needs a file" : gone ? "Pay rows deleted" : unscored ? "Six of seven ready" : "All seven ready",
      done: Boolean(dataset) && !gone && unscored === 0,
      href: page("measures"),
    },
    {
      key: "flags",
      label: "Flags",
      state: !dataset ? "Needs a file" : gone ? "Pay rows deleted" : unscored ? "Waits for grouping" : flags.total === 0 ? "None flagged" : `${flags.settled} of ${flags.total} settled`,
      done: Boolean(dataset) && !gone && unscored === 0 && flags.settled === flags.total,
      href: page("flags"),
    },
    {
      key: "report",
      label: "Report",
      state: !dataset ? "Needs a file" : reports.some((r) => r.submittedOn) ? "Submitted" : reports.length ? `${reports.length} saved` : "Not saved yet",
      done: reports.length > 0,
      href: page("report"),
    },
  ];
}
