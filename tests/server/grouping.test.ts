import { beforeAll, expect, test } from "vitest";
import { SAMPLE_JOBS } from "@/sample/generate";
import { analyse, datasetJobs, datasetWorkers, jobBand, unscoredJobs } from "@/server/analysis";
import { listDatasets, ownedCompany, type Company, type Dataset } from "@/server/companies";
import { createDemo } from "@/server/demo";
import { groupingInput, saveGrouping } from "@/server/grouping";

let userId: string, companyId: string, dataset: Dataset;
const company = (): Company => ownedCompany(userId, companyId)!;
const job = (title: string) => {
  const { id, skills, effort, responsibility, conditions } = datasetJobs(dataset.id).find((j) => j.title === title)!;
  return { id, skills, effort, responsibility, conditions, overrideBand: null as number | null, overrideReason: "" };
};
const band = (title: string) => jobBand(datasetJobs(dataset.id).find((j) => j.title === title)!, company().settings).band;
const rules = { weights: { skills: 25, effort: 25, responsibility: 25, conditions: 25 }, weightsReason: "", bandWidth: 50 };
const save = (input: unknown) => saveGrouping(company(), dataset, userId, groupingInput.parse(input));

beforeAll(() => {
  const demo = createDemo()!;
  userId = demo.user.id;
  companyId = demo.company.id;
  dataset = listDatasets(companyId)[0]!;
});

test("changing a level moves the job and changes measure (g)", () => {
  const before = analyse(datasetWorkers(company(), dataset), company().settings);
  expect(band("Packer")).toBe(2);
  save({ ...rules, jobs: [{ ...job("Packer"), effort: 4 }] });
  expect(band("Packer")).toBe(3);
  const after = analyse(datasetWorkers(company(), dataset), company().settings);
  const women = (a: typeof after) => a.measures.categories.find((c) => c.key === "3")!.nWomen;
  expect(women(after)).toBe(women(before) + 11);
  // Company measures do not depend on the grouping.
  expect(after.measures.mean).toEqual(before.measures.mean);
  save({ ...rules, jobs: [{ ...job("Packer"), ...SAMPLE_JOBS.Packer }] });
});

test("a move by hand needs a reason, and wins over the score", () => {
  const move = { ...job("Cleaner"), overrideBand: 4 };
  expect(groupingInput.safeParse({ ...rules, jobs: [{ ...move, overrideReason: "Too short" }] }).error!.issues[0]!.path).toEqual(["jobs", 0, "overrideReason"]);
  save({ ...rules, jobs: [{ ...move, overrideReason: "Handles hazardous chemicals daily." }] });
  expect(band("Cleaner")).toBe(4);
  save({ ...rules, jobs: [job("Cleaner")] });
  expect(band("Cleaner")).toBe(2);
});

test("weights must add up to 100, and unequal weights need a reason", () => {
  const weights = { skills: 30, effort: 20, responsibility: 30, conditions: 20 };
  expect(groupingInput.safeParse({ ...rules, jobs: [], weights: { ...weights, skills: 31 } }).success).toBe(false);
  expect(groupingInput.safeParse({ ...rules, jobs: [], weights }).error!.issues[0]!.path).toEqual(["weightsReason"]);
  save({ jobs: [], weights, weightsReason: "Agreed with the works council in May.", bandWidth: 60 });
  expect(company().settings).toMatchObject({ criteriaWeights: weights, bandWidth: 60 });
  save({ ...rules, jobs: [] });
});

test("an unscored job is counted, and a job from another workspace cannot be changed", () => {
  save({ ...rules, jobs: [{ ...job("Accountant"), skills: null }] });
  expect(unscoredJobs(company(), dataset)).toBe(1);

  const other = createDemo()!;
  const theirs = listDatasets(other.company.id)[0]!;
  const target = datasetJobs(theirs.id)[0]!;
  save({ ...rules, jobs: [{ ...job("Packer"), id: target.id, skills: 5 }] });
  expect(datasetJobs(theirs.id)[0]).toEqual(target);
});
