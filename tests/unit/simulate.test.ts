import { describe, expect, test } from "vitest";
import { payWorkers } from "@/engine/measures";
import { percentToFixed, ticksToFixed } from "@/engine/money";
import { companyAverages, floorRange, lowestFloor, simulate, type Plan } from "@/engine/simulate";
import { defaultSettings } from "@/rules/settings";
import { fixtureA, hourly } from "./fixture-a";

const settings = defaultSettings();
const { paid } = payWorkers(fixtureA());
const c3 = paid.filter((w) => w.categoryKey === "C3");
const women = c3.filter((w) => w.sex === "F").map((w) => w.id);
const run = (plan: Plan) => {
  const r = simulate(c3, companyAverages(paid), plan, settings);
  if (!r.category.ok || !r.company.ok) throw new Error("expected gaps");
  return {
    men: ticksToFixed(r.category.men, 4), women: ticksToFixed(r.category.women, 4), gap: percentToFixed(r.category.gap, 4),
    flagged: r.flagged, cost: r.costCents / 100, company: percentToFixed(r.company.gap, 4),
  };
};
const floor = (cents: number) => run({ mode: "floor", floorCents: cents });

describe("PRD S10, category C3", () => {
  test("floors for both sexes", () => {
    expect(floor(2000)).toMatchObject({ men: "22.0000", women: "20.8333", gap: "5.3030", flagged: true, cost: 2000 });
    expect(floor(2019)).toMatchObject({ gap: "5.0008", flagged: true });
    expect(floor(2020)).toMatchObject({ men: "22.0667", women: "20.9667", gap: "4.9849", flagged: false, cost: 3000 });
    expect(floor(2050)).toMatchObject({ men: "22.1667", women: "21.1667", gap: "4.5113", flagged: false, cost: 4500, company: "3.8023" });
  });

  test("the lowest floor that works is 20.20", () => {
    expect(lowestFloor(c3, settings)).toBe(2020);
  });

  test("raising only the women to 20.10 lands on exactly 5% and stays flagged", () => {
    expect(run({ mode: "amount", ids: women, cents: 2010 })).toMatchObject({ gap: "5.0000", flagged: true });
    expect(run({ mode: "amount", ids: women, cents: 2011 })).toMatchObject({ gap: "4.9697", flagged: false, cost: 2330 });
  });
});

test("a percentage raises only the chosen people, and an amount never lowers anyone", () => {
  const people = payWorkers([hourly("a", "F", 20), hourly("b", "F", 30), hourly("c", "M", 30)]).paid;
  const at = (plan: Plan) => [...simulate(people, companyAverages(people), plan, settings).raises];
  expect(at({ mode: "percent", ids: ["a"], bps: 250 })).toEqual([["a", 5000]]);
  expect(at({ mode: "amount", ids: ["a", "b", "not here"], cents: 2500 })).toEqual([["a", 50_000]]);
});

test("cost uses yearly contracted hours when they are known", () => {
  const people = payWorkers([{ ...hourly("a", "F", 20), yearlyHoursHundredths: 208_571 }, hourly("c", "M", 30), hourly("x", "X", 20)]).paid;
  const result = simulate(people, companyAverages(people), { mode: "floor", floorCents: 2100 }, settings);
  // 1.00 x 2,085.71 hours, plus 1.00 x the 100 hours paid in the period.
  expect(result).toMatchObject({ costCents: 218_571, costedOnPeriodHours: 1, raised: { women: 1, men: 0, other: 1 } });
});

test("says so when variable pay keeps the gap open at every floor", () => {
  const people = payWorkers([hourly("m", "M", 20, 10), hourly("f", "F", 18, 0)]).paid;
  expect(lowestFloor(people, settings)).toBeNull();
  const onlyVariable = payWorkers([hourly("m", "M", 20, 0.2), hourly("f", "F", 18, 0.1)]).paid;
  expect(lowestFloor(onlyVariable, settings)).not.toBeNull();
  expect(lowestFloor(onlyVariable, { ...settings, flagBasis: "any" })).toBeNull();
});

test("the fast search agrees with trying every floor in the simulator", () => {
  // A small fixed pseudo-random sequence, so a failure can be repeated.
  let seed = 7;
  const next = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n;
  for (let round = 0; round < 40; round++) {
    const people = payWorkers(
      Array.from({ length: 3 + next(8) }, (_, i) => hourly(`w${i}`, i % 3 === 0 ? "M" : i % 3 === 1 ? "F" : next(4) ? "F" : "X", 15 + next(200) / 100, next(150) / 100)),
    ).paid;
    for (const flagBasis of ["total", "any"] as const) {
      const s = { ...settings, flagBasis };
      const { min, max } = floorRange(people);
      let slow: number | null = null;
      for (let c = min; c <= max && slow === null; c++)
        if (!simulate(people, companyAverages(people), { mode: "floor", floorCents: c }, s).flagged) slow = c;
      expect(lowestFloor(people, s)).toBe(slow);
    }
  }
});
