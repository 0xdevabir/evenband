import "server-only";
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
  return [
    {
      key: "import",
      label: "Import",
      state: dataset ? `${dataset.rowsTotal.toLocaleString("en-GB")} workers` : "No file yet",
      done: Boolean(dataset),
      href: `${root}/import`,
    },
  ];
}
