import { describe, expect, test } from "vitest";
import { addDays, addMonths, daysInclusive, isIsoDate } from "@/engine/dates";
import { disclosure, isSmallGroup, otherGenderCount } from "@/engine/privacy";
import { reportingScope } from "@/engine/scope";
import { bandFor, bandRange, jobPoints, nearLine } from "@/engine/scoring";
import { describeSettings } from "@/rules/describe";
import { defaultSettings, settingsSchema } from "@/rules/settings";

test("plus N months keeps the day, or takes the last day of the month (PRD 2.9)", () => {
  expect(addMonths("2026-12-31", 2)).toBe("2027-02-28");
  expect(addMonths("2027-06-07", 6)).toBe("2027-12-07");
  expect(addMonths("2027-08-31", 6)).toBe("2028-02-29");
  expect(addMonths("2026-11-15", 2)).toBe("2027-01-15");
});

test("dates", () => {
  expect(daysInclusive("2026-01-01", "2026-12-31")).toBe(365);
  expect(daysInclusive("2026-07-01", "2026-12-31")).toBe(184);
  expect(daysInclusive("2026-08-01", "2026-12-31")).toBe(153);
  expect(addDays("2026-12-25", 365)).toBe("2027-12-25");
  expect(["2026-02-29", "2028-02-29", "2026-2-1", "31.12.2026"].map(isIsoDate)).toEqual([false, true, false, false]);
});

test("reporting scope by headcount (PRD 2.2)", () => {
  const row = (n: number) => {
    const s = reportingScope(n);
    return s.duty ? [s.firstReport, s.everyYears] : null;
  };
  expect(row(250)).toEqual(["2027-06-07", 1]);
  expect(row(249)).toEqual(["2027-06-07", 3]);
  expect(row(150)).toEqual(["2027-06-07", 3]);
  expect(row(149)).toEqual(["2031-06-07", 3]);
  expect(row(100)).toEqual(["2031-06-07", 3]);
  expect(row(99)).toBeNull();
});

describe("job scoring (PRD 2.8)", () => {
  const even = { skills: 25, effort: 25, responsibility: 25, conditions: 25 };
  test.each([
    [{ skills: 30, effort: 20, responsibility: 30, conditions: 20 }, [4, 3, 3, 2], 310, 5],
    [even, [1, 1, 1, 1], 100, 1],
    [even, [5, 5, 5, 5], 500, 8],
    [even, [3, 2, 2, 3], 250, 4],
    [even, [2, 3, 2, 3], 250, 4],
    [even, [3, 2, 2, 2], 225, 3],
  ])("weights %o and levels %o", (weights, [skills, effort, responsibility, conditions], points, band) => {
    const levels = { skills: skills!, effort: effort!, responsibility: responsibility!, conditions: conditions! };
    expect(jobPoints(levels, weights)).toBe(points);
    expect(bandFor(points, 50)).toBe(band);
  });

  test("near the line is within 10 points of an edge", () => {
    expect([239, 240, 250, 260, 261].map((p) => nearLine(p, 50))).toEqual([false, true, true, true, false]);
    // No line below band 1, and none inside the last band.
    expect(nearLine(100, 50)).toBe(false);
    expect(nearLine(500, 50)).toBe(false);
  });

  test("band ranges cover every point once", () => {
    for (const width of [20, 50, 75, 200]) {
      for (let p = 100; p <= 500; p++) {
        const { from, to } = bandRange(bandFor(p, width), width);
        expect(p >= from && p <= to).toBe(true);
      }
    }
  });
});

describe("small groups (PRD 2.10)", () => {
  const rule = (smallGroupRule: "unknown" | "restrict_allowed" | "no_restriction") => ({ smallGroupRule, minGroupSize: 5 });

  test("below the minimum for either sex", () => {
    expect(isSmallGroup(5, 5, 5)).toBe(false);
    expect(isSmallGroup(4, 50, 5)).toBe(true);
    expect(isSmallGroup(50, 1, 5)).toBe(true);
    expect(isSmallGroup(0, 9, 5)).toBe(false);
  });

  test("each rule", () => {
    expect(disclosure(4, 9, rule("unknown"))).toBe("blocked");
    expect(disclosure(4, 9, rule("restrict_allowed"))).toBe("restricted");
    expect(disclosure(4, 9, rule("no_restriction"))).toBe("warn");
    for (const r of ["unknown", "restrict_allowed", "no_restriction"] as const) expect(disclosure(5, 9, rule(r))).toBe("show");
  });

  test("a small number of X workers is not counted out loud", () => {
    expect(otherGenderCount(4, 5)).toBe("a small number");
    expect(otherGenderCount(5, 5)).toBe("5");
  });
});

test("settings defaults match PRD 2.12, and bad values are refused", () => {
  expect(defaultSettings()).toMatchObject({
    periodStart: "2026-01-01", periodEnd: "2026-12-31", flagThresholdBps: 500, flagBasis: "total", flagDirection: "either",
    remedyMonths: 6, infoReply: { value: 2, unit: "months" }, headlinePay: "hourly", hoursBasis: "contractual",
    variableBase: "all", quartileTies: "proportional", smallGroupRule: "unknown", minGroupSize: 5, bandWidth: 50, retentionDays: 365,
  });
  const bad = [
    { criteriaWeights: { skills: 40, effort: 25, responsibility: 25, conditions: 25 } },
    { minGroupSize: 1 }, { minGroupSize: 21 }, { retentionDays: 29 }, { retentionDays: 1826 },
    { periodStart: "2026-12-31", periodEnd: "2026-01-01" },
  ];
  for (const input of bad) expect(settingsSchema.safeParse(input).success).toBe(false);
});

test("a changed value is no longer labelled as the Directive's own", () => {
  const status = (over: object, key: string) => describeSettings(settingsSchema.parse(over)).find((l) => l.key === key)!.status;
  expect(status({}, "flagThresholdBps")).toBe("directive");
  expect(status({ flagThresholdBps: 800 }, "flagThresholdBps")).toBe("looser");
  expect(status({ flagThresholdBps: 400 }, "flagThresholdBps")).toBe("stricter");
  expect(status({ remedyMonths: 7 }, "remedyMonths")).toBe("looser");
  expect(status({}, "infoReply")).toBe("directive");
  expect(status({ infoReply: { value: 30, unit: "days" } }, "infoReply")).toBe("stricter");
  expect(status({ infoReply: { value: 60, unit: "days" } }, "infoReply")).toBe("looser");
});
