import "server-only";
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db/client";
import { companyAverages, simulate, type Plan } from "@/engine/simulate";
import { presentSimulation, type SimulationView } from "@/report/plan";
import { datasetAnalysis } from "./analysis";
import { audit } from "./audit";
import type { Company, Dataset } from "./companies";

const MAX_SCENARIOS = 20;
const pay = z.number().int().min(0).max(100_000_000);
const ids = z.array(z.string().max(64)).min(1, "Choose at least one person.").max(20_000);

export const scenarioInput = z.object({
  name: z.string().trim().min(1, "Give the scenario a name.").max(80, "Use 80 characters or fewer."),
  employerBps: z.number().int().min(0).max(10_000),
  plan: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("floor"), floorCents: pay }),
    z.object({ mode: z.literal("percent"), ids, bps: z.number().int().min(1, "Enter a percentage above 0.").max(100_000) }),
    z.object({ mode: z.literal("amount"), ids, cents: pay }),
  ]),
});
type Params = { plan: Plan; employerBps: number };

export interface ScenarioRow extends Params {
  id: string;
  name: string;
  view: SimulationView;
}

const table = schema.scenarios;
const inCategory = (dataset: Dataset, key: string) => and(eq(table.datasetId, dataset.id), eq(table.categoryKey, key));
const find = (company: Company, dataset: Dataset, key: string) => datasetAnalysis(company, dataset).categories.find((c) => c.measure.key === key);

/** Only the plan is stored. Results are worked out on read, so a change of rules or groups never leaves an old figure behind. */
export function listScenarios(company: Company, dataset: Dataset, key: string): ScenarioRow[] {
  const category = find(company, dataset, key);
  if (!category) return [];
  const averages = companyAverages(datasetAnalysis(company, dataset).paid);
  const { settings } = company;
  return getDb().select().from(table).where(inCategory(dataset, key)).orderBy(asc(table.createdAt)).all().map((row) => {
    const { plan, employerBps } = row.params as Params;
    return { id: row.id, name: row.name, plan, employerBps, view: presentSimulation(simulate(category.workers, averages, plan, settings), employerBps, settings.flagThresholdBps, dataset.currency) };
  });
}

export function saveScenario(company: Company, dataset: Dataset, userId: string, key: string, input: z.infer<typeof scenarioInput>): string | null {
  const category = find(company, dataset, key);
  if (!category) return "This category no longer exists. Reload the page.";
  const { plan } = input;
  if (plan.mode !== "floor") {
    const known = new Set(category.workers.map((w) => w.id));
    if (!plan.ids.every((id) => known.has(id))) return "Some of the people chosen are no longer in this category. Reload the page.";
  }
  const { n } = getDb().select({ n: count() }).from(table).where(inCategory(dataset, key)).get()!;
  if (n >= MAX_SCENARIOS) return `A category holds up to ${MAX_SCENARIOS} scenarios. Delete one first.`;
  getDb().insert(table).values({ datasetId: dataset.id, categoryKey: key, name: input.name, params: { plan, employerBps: input.employerBps } }).run();
  audit(company.id, userId, "review", "Pay scenario saved");
  return null;
}

export function deleteScenario(company: Company, dataset: Dataset, userId: string, key: string, id: string): boolean {
  const gone = getDb().delete(table).where(and(inCategory(dataset, key), eq(table.id, id))).run().changes > 0;
  if (gone) audit(company.id, userId, "review", "Pay scenario deleted");
  return gone;
}
