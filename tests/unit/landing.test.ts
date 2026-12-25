import { expect, test } from "vitest";
import { floorRange, lowestFloor, simulate } from "@/engine/simulate";
import { sampleResults } from "@/sample/results";

test("the landing page strip starts flagged with nobody raised, and has a floor that works", () => {
  const { people, company, settings, flagged, measures } = sampleResults();
  expect(people.length).toBe(50);
  expect(flagged).toBe(3);
  expect(measures.categories).toHaveLength(7);

  const start = simulate(people, company, { mode: "floor", floorCents: floorRange(people).min }, settings);
  expect([start.flagged, start.raises.size, start.costCents]).toEqual([true, 0, 0]);

  const answer = lowestFloor(people, settings)!;
  expect(simulate(people, company, { mode: "floor", floorCents: answer }, settings).flagged).toBe(false);
  expect(simulate(people, company, { mode: "floor", floorCents: answer - 1 }, settings).flagged).toBe(true);
});
