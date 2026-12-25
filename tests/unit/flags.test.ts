import { describe, expect, test } from "vitest";
import { displayGap, flagCategory, flagStanding, gapInWords, reachesThreshold, type ReviewState } from "@/engine/flags";
import { computeMeasures } from "@/engine/measures";
import type { Gap } from "@/engine/types";
import { defaultSettings } from "@/rules/settings";
import { fixtureA, hourly } from "./fixture-a";

const settings = defaultSettings();
const pair = (man: number, woman: number) => computeMeasures([hourly("m", "M", man), hourly("w", "F", woman)], settings).mean;
const shown = (gap: Gap) => (gap.ok ? displayGap(gap.gap, 500) : gap.reason);

describe("boundary cases (PRD 2.7)", () => {
  test("exactly 5% is flagged", () => {
    expect(shown(pair(20, 19))).toBe("5.00%");
    expect(reachesThreshold(pair(20, 19), settings)).toBe(true);
  });

  test("4.9995% is not, and does not read 5.00%", () => {
    expect(reachesThreshold(pair(20, 19.0001), settings)).toBe(false);
    expect(shown(pair(20, 19.0001))).toBe("just under 5%");
  });

  test("-5% counts in either direction unless the setting says otherwise", () => {
    const gap = pair(20, 21);
    expect(shown(gap)).toBe("-5.00%");
    expect(reachesThreshold(gap, settings)).toBe(true);
    expect(reachesThreshold(gap, { ...settings, flagDirection: "women_lower" })).toBe(false);
  });

  test("a zero male average is not calculable", () => {
    expect(shown(pair(0, 12))).toBe("male_reference_zero");
    expect(reachesThreshold(pair(0, 12), settings)).toBe(false);
  });

  test("averages that do not divide evenly are still compared exactly", () => {
    // Three men on 20.00 and three women averaging 19.0000333...
    const rows = [1, 2, 3].map((i) => hourly(`m${i}`, "M", 20));
    const women = [19, 19, 19.0001].map((pay, i) => hourly(`w${i}`, "F", pay));
    const gap = computeMeasures([...rows, ...women], settings).mean;
    expect(shown(gap)).toBe("just under 5%");
    expect(reachesThreshold(gap, settings)).toBe(false);
  });

  test("a changed threshold uses the same rule", () => {
    expect(reachesThreshold(pair(20, 19.4), { ...settings, flagThresholdBps: 300 })).toBe(true);
    expect(reachesThreshold(pair(20, 19.4001), { ...settings, flagThresholdBps: 300 })).toBe(false);
  });
});

describe("which pay is tested", () => {
  const [c3, c5] = computeMeasures(fixtureA(), settings).categories;

  test("Fixture A: C3 is flagged, C5 has a watch note for variable pay", () => {
    expect(flagCategory(c3!, settings)).toMatchObject({ flagged: true, watch: [] });
    expect(flagCategory(c5!, settings)).toMatchObject({ flagged: false, watch: ["variable"] });
  });

  test("basis `any` also flags C5", () => {
    expect(flagCategory(c5!, { ...settings, flagBasis: "any" })).toMatchObject({ flagged: true, watch: [] });
  });
});

test("gaps in words", () => {
  const words = (m: number, w: number) => {
    const gap = pair(m, w);
    return gap.ok ? gapInWords(gap.gap, 500) : "";
  };
  expect(words(22, 20.5)).toBe("paid 6.82% less per hour on average");
  expect(words(20, 21)).toBe("paid 5.00% more per hour on average");
  expect(words(20, 20)).toBe("paid the same per hour on average");
  expect(words(20, 19.0001)).toBe("paid just under 5% less per hour on average");
  expect(words(100, 99.9999)).toBe("paid less than 0.01% less per hour on average");
});

describe("status (PRD 2.6)", () => {
  const none: ReviewState = { readyAt: null, repsView: null, remedyNote: null, remedyDue: null, remediedAt: null };
  const at = (over: Partial<ReviewState> | null, submitted: string | null, today: string) =>
    flagStanding(over && { ...none, ...over }, submitted, today, 6);

  test("needs review until something is recorded", () => {
    expect(at(null, null, "2027-06-01").status).toBe("needs_review");
    expect(at({}, "2027-06-07", "2027-12-07").status).toBe("needs_review");
  });

  test("reason recorded", () => {
    expect(at({ readyAt: "x", repsView: "agreed" }, "2027-06-07", "2028-03-01")).toMatchObject({ status: "reason_recorded", settled: true });
  });

  test("a reason the representatives did not accept is not settled", () => {
    expect(at({ readyAt: "x", repsView: "did_not_agree" }, null, "2027-06-07")).toMatchObject({
      status: "reason_recorded", settled: false, repsDisagree: true,
    });
    expect(at({ readyAt: "x", repsView: "did_not_agree" }, "2027-06-07", "2027-12-08").status).toBe("joint_assessment_likely");
  });

  test("remedy planned, then remedied", () => {
    const plan = { remedyNote: "Raise the floor", remedyDue: "2027-09-01" };
    expect(at(plan, "2027-06-07", "2027-08-01").status).toBe("remedy_planned");
    expect(at({ ...plan, remediedAt: "2027-09-01" }, "2027-06-07", "2028-01-01")).toMatchObject({ status: "remedied", settled: true });
  });

  test("joint assessment likely the day after six months, not on the day", () => {
    expect(at(null, "2027-06-07", "2027-12-07")).toMatchObject({ status: "needs_review", deadline: "2027-12-07", deadlinePassed: false });
    expect(at(null, "2027-06-07", "2027-12-08").status).toBe("joint_assessment_likely");
    expect(at({ remedyNote: "x", remedyDue: "2028-01-01" }, "2027-06-07", "2027-12-08").status).toBe("joint_assessment_likely");
  });
});
