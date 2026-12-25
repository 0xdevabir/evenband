import { describe, expect, test } from "vitest";
import { centsToFixed, hourlyTicks, percentToFixed, ticksToFixed } from "@/engine/money";
import { contractedHours, paidHours, type HoursInput } from "@/engine/hours";
import { computeMeasures, payWorkers } from "@/engine/measures";
import { quartileSizes } from "@/engine/quartiles";
import { median } from "@/engine/stats";
import type { Gap } from "@/engine/types";
import { defaultSettings } from "@/rules/settings";
import { fixtureA, hourly, shuffled } from "./fixture-a";

const settings = defaultSettings();
const pct = (gap: Gap) => (gap.ok ? percentToFixed(gap.gap, 4) : gap.reason);
const sides = (gap: Gap, format = ticksToFixed) => (gap.ok ? [format(gap.men, 4), format(gap.women, 4)] : null);

test("hourly pay is held in ticks, rounded half up", () => {
  expect(hourlyTicks(4_000_000, 200_000)).toBe(200_000);
  expect(hourlyTicks(1, 20_000)).toBe(1); // 0.5 rounds up
  expect(hourlyTicks(1, 20_001)).toBe(0);
  expect(hourlyTicks(10_000_000_000, 1)).toBe(100_000_000_000_000);
});

describe("Fixture A (PRD 2.7)", () => {
  const m = computeMeasures(fixtureA(), settings);

  test("hourly pay per person", () => {
    const { paid } = payWorkers(fixtureA());
    expect(paid.map((w) => [w.id, w.baseTicks / 10_000, w.varTicks / 10_000, w.totalTicks / 10_000])).toEqual([
      ["M1", 20, 2, 22],
      ["M2", 22, 0, 22],
      ["M3", 21, 1, 22],
      ["W1", 19, 1, 20],
      ["W2", 20, 0, 20],
      ["W3", 21, 0.5, 21.5],
      ["M4", 30, 3, 33],
      ["M5", 32, 0, 32],
      ["W4", 31, 1.5, 32.5],
      ["W5", 30, 0.5, 30.5],
    ]);
  });

  test("(a) mean and (c) median", () => {
    expect(sides(m.mean)).toEqual(["26.2000", "24.9000"]);
    expect(pct(m.mean)).toBe("4.9618");
    expect(sides(m.median)).toEqual(["22.0000", "21.5000"]);
    expect(pct(m.median)).toBe("2.2727");
  });

  test("(b) and (d) variable pay, both ways of counting", () => {
    expect(sides(m.variableMean.all)).toEqual(["1.2000", "0.7000"]);
    expect(pct(m.variableMean.all)).toBe("41.6667");
    expect(sides(m.variableMean.recipients)).toEqual(["2.0000", "0.8750"]);
    expect(pct(m.variableMean.recipients)).toBe("56.2500");
    expect(sides(m.variableMedian.all)).toEqual(["1.0000", "0.5000"]);
    expect(pct(m.variableMedian.all)).toBe("50.0000");
    expect(sides(m.variableMedian.recipients)).toEqual(["2.0000", "0.7500"]);
    expect(pct(m.variableMedian.recipients)).toBe("62.5000");
  });

  test("(e) people receiving variable pay", () => {
    expect(m.receiving).toEqual({ men: { received: 3, of: 5 }, women: { received: 4, of: 5 } });
  });

  test("annual gap, the secondary figure", () => {
    expect(sides(m.annual.mean, centsToFixed)).toEqual(["48000.0000", "39700.0000"]);
    expect(pct(m.annual.mean)).toBe("17.2917");
  });

  test("the engine does not return the total pay over total hours answer", () => {
    expect(pct(m.mean)).not.toBe("6.9531");
    expect(sides(m.mean)).not.toEqual(["26.6667", "24.8125"]);
  });

  test("(f) quartile bands of 3, 2, 3 and 2", () => {
    if (!m.quartiles.ok) throw new Error("expected bands");
    expect(m.quartiles.bands.map((b) => [b.women, b.men])).toEqual([[3, 0], [0, 2], [1, 2], [1, 1]]);
    expect(m.quartiles.bands.map((b) => (b.womenShare * 100).toFixed(2))).toEqual(["100.00", "0.00", "33.33", "50.00"]);
    expect(m.quartiles.bands.map((b) => b.ofAllWomen)).toEqual([0.6, 0, 0.2, 0.2]);
  });

  test("(g) by category, split into basic and variable", () => {
    expect(m.categories.map((c) => [c.key, pct(c.base), pct(c.variable), pct(c.total)])).toEqual([
      ["C3", "4.7619", "50.0000", "6.8182"],
      ["C5", "1.6129", "33.3333", "3.0769"],
    ]);
    expect(sides(m.categories[0]!.total)).toEqual(["22.0000", "20.5000"]);
    expect(sides(m.categories[1]!.base)).toEqual(["31.0000", "30.5000"]);
  });

  test("(g) variable pay follows the recipients setting", () => {
    const [c3, c5] = computeMeasures(fixtureA(), { ...settings, variableBase: "recipients" }).categories;
    // C3: men 2 and 1, women 1 and 0.50. C5: men 3, women 1.50 and 0.50.
    expect(sides(c3!.variable)).toEqual(["1.5000", "0.7500"]);
    expect(pct(c3!.variable)).toBe("50.0000");
    expect(sides(c5!.variable)).toEqual(["3.0000", "1.0000"]);
    expect(pct(c5!.variable)).toBe("66.6667");
  });

  test("row order changes nothing", () => {
    for (const seed of [1, 7, 99]) expect(computeMeasures(shuffled(fixtureA(), seed), settings)).toEqual(m);
  });
});

describe("quartile ties", () => {
  const tied = [
    hourly("a", "F", 10), hourly("b", "M", 11), hourly("c", "F", 12), hourly("d", "F", 12),
    hourly("e", "M", 12), hourly("f", "M", 15), hourly("g", "F", 16), hourly("h", "M", 17),
  ];

  test("tied people are split in proportion, whatever the row order", () => {
    for (const rows of [tied, shuffled(tied, 3), shuffled(tied, 42)]) {
      const { quartiles } = computeMeasures(rows, settings);
      if (!quartiles.ok) throw new Error("expected bands");
      expect(quartiles.bands.map((b) => [b.women.toFixed(4), b.men.toFixed(4), (b.womenShare * 100).toFixed(2)])).toEqual([
        ["1.0000", "1.0000", "50.00"],
        ["1.3333", "0.6667", "66.67"],
        ["0.6667", "1.3333", "33.33"],
        ["1.0000", "1.0000", "50.00"],
      ]);
    }
  });

  test("the worker ID setting gives whole people", () => {
    for (const rows of [tied, shuffled(tied, 5)]) {
      const { quartiles } = computeMeasures(rows, { ...settings, quartileTies: "worker_id" });
      if (!quartiles.ok) throw new Error("expected bands");
      expect(quartiles.bands.map((b) => [b.women, b.men])).toEqual([[1, 1], [2, 0], [0, 2], [1, 1]]);
    }
  });

  test("a tie wider than a whole band", () => {
    const { quartiles } = computeMeasures(
      ["F", "M", "F", "M", "F", "M", "F", "M"].map((sex, i) => hourly(`w${i}`, sex as "F" | "M", 12)),
      settings,
    );
    if (!quartiles.ok) throw new Error("expected bands");
    expect(quartiles.bands.map((b) => [b.women, b.men])).toEqual([[1, 1], [1, 1], [1, 1], [1, 1]]);
  });

  test("band sizes for uneven totals", () => {
    expect([8, 9, 10, 11].map(quartileSizes)).toEqual([[2, 2, 2, 2], [3, 2, 2, 2], [3, 2, 3, 2], [3, 3, 3, 2]]);
  });

  test("fewer than four workers", () => {
    const { quartiles } = computeMeasures([hourly("a", "F", 10), hourly("b", "M", 11), hourly("c", "M", 12)], settings);
    expect(quartiles).toEqual({ ok: false, reason: "too_few_workers" });
  });
});

describe("not calculable", () => {
  test("one sex only, or nobody", () => {
    expect(pct(computeMeasures([hourly("a", "F", 10)], settings).mean)).toBe("no_men");
    expect(pct(computeMeasures([hourly("a", "M", 10)], settings).median)).toBe("no_women");
    expect(pct(computeMeasures([], settings).mean)).toBe("no_men");
  });

  test("a zero male reference is never divided by", () => {
    const m = computeMeasures([hourly("a", "M", 10), hourly("b", "F", 10, 1)], settings);
    expect(pct(m.variableMean.all)).toBe("male_reference_zero");
    expect(pct(m.variableMedian.all)).toBe("male_reference_zero");
    expect(pct(m.variableMean.recipients)).toBe("no_men");
  });

  test("a zero male median with a mean above zero", () => {
    const m = computeMeasures([hourly("a", "M", 10), hourly("b", "M", 10), hourly("c", "M", 10, 3), hourly("d", "F", 10, 1)], settings);
    expect(pct(m.variableMedian.all)).toBe("male_reference_zero");
    expect(pct(m.variableMean.all)).toBe("0.0000");
  });
});

test("workers recorded as X are counted but left out of every comparison and the ranking", () => {
  const withX = computeMeasures([...fixtureA(), hourly("X1", "X", 500, 100, "C3")], settings);
  const without = computeMeasures(fixtureA(), settings);
  expect(withX.counts.other).toBe(1);
  expect(withX.mean).toEqual(without.mean);
  expect(withX.quartiles).toEqual(without.quartiles);
  expect(withX.categories[0]!.total).toEqual(without.categories[0]!.total);
  expect(withX.categories[0]!.nOther).toBe(1);
});

test("a worker with no paid hours is left out and counted", () => {
  const m = computeMeasures([...fixtureA(), { ...hourly("Z", "M", 90), hoursHundredths: 0 }], settings);
  expect(m.counts.noPaidHours).toBe(1);
  expect(pct(m.mean)).toBe("4.9618");
});

test("medians of odd and even counts, and repeated values", () => {
  expect(median([5, 1, 3])).toEqual({ sum: 3n, n: 1 });
  expect(median([4, 1, 3, 2])).toEqual({ sum: 5n, n: 2 });
  expect(median([2, 2, 2, 9])).toEqual({ sum: 4n, n: 2 });
});

describe("hours (PRD 2.4 and 2.7)", () => {
  const period = { periodStart: "2026-01-01", periodEnd: "2026-12-31" };
  const person = (over: Partial<HoursInput>): HoursInput => ({
    weeklyHoursH: 4000, hoursGivenH: null, unpaidH: 0, overtimeH: 0, startDate: null, endDate: null, ...over,
  });

  test("weekly hours over the days employed", () => {
    expect(contractedHours(person({}), period)).toBe(208_571);
    expect(contractedHours(person({ weeklyHoursH: 2000, startDate: "2026-07-01" }), period)).toBe(52_571);
    expect(contractedHours(person({}), { periodStart: "2026-08-01", periodEnd: "2026-12-31" })).toBe(87_429);
    expect(contractedHours(person({ startDate: "2020-01-01", endDate: "2026-01-07" }), period)).toBe(4000);
    expect(contractedHours(person({ startDate: "2027-01-01" }), period)).toBe(0);
  });

  test("hours in the file win over weekly hours", () => {
    expect(contractedHours(person({ hoursGivenH: 150_000 }), period)).toBe(150_000);
  });

  test("absence comes off in both cases, overtime only when the setting says so", () => {
    const w = person({ hoursGivenH: 150_000, unpaidH: 10_000, overtimeH: 5_000 });
    expect(paidHours(w, period, "contractual")).toBe(140_000);
    expect(paidHours(w, period, "contractual_plus_overtime")).toBe(145_000);
    expect(paidHours(person({ unpaidH: 208_571 }), period, "contractual")).toBe(0);
  });
});
