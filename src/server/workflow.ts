import "server-only";
import { plural } from "@/components/format";
import { unscoredJobs } from "./analysis";
import type { Company, Dataset } from "./companies";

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
  const page = (name: string) => (dataset ? `${root}/d/${dataset.id}/${name}` : null);
  const unscored = dataset ? unscoredJobs(company, dataset) : 0;
  return [
    {
      key: "import",
      label: "Import",
      state: dataset ? plural(dataset.rowsTotal, "worker") : "No file yet",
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
      state: !dataset ? "Needs a file" : unscored ? "Six of seven ready" : "All seven ready",
      done: Boolean(dataset) && unscored === 0,
      href: page("measures"),
    },
  ];
}
