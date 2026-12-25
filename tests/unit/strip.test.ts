import { describe, expect, test } from "vitest";
import { displayGap, reachesThreshold } from "@/engine/flags";
import { mean, meanGap } from "@/engine/stats";
import { outsideBand, payScale, ratioToPay, stack, stripBand } from "@/engine/strip";
import { payWorkers } from "@/engine/measures";
import { hourly } from "./fixture-a";

const settings = { flagThresholdBps: 500, flagDirection: "either" as const };

function look(men: number, women: number, flagDirection: "either" | "women_lower" = "either") {
  const s = { ...settings, flagDirection };
  const { paid } = payWorkers([hourly("m", "M", men), hourly("f", "F", women)]);
  const gap = meanGap(paid, (w) => w.totalTicks);
  if (!gap.ok) throw new Error("expected a gap");
  return { engine: reachesThreshold(gap, s), picture: outsideBand(gap.women, stripBand(gap.men, s)), text: displayGap(gap.gap, 500) };
}

describe("picture, table text and engine agree", () => {
  test.each([
    [20, 19, true, "5.00%"],
    [20, 19.0001, false, "just under 5%"],
    [20, 21, true, "-5.00%"],
    [20, 20.9999, false, "just under 5%"],
    [20, 20, false, "0.00%"],
  ])("men %d, women %d", (men, women, flagged, text) => {
    expect(look(men, women)).toEqual({ engine: flagged, picture: flagged, text });
  });

  test("with only lower pay for women flagged, the band has no upper edge", () => {
    expect(look(20, 25, "women_lower")).toMatchObject({ engine: false, picture: false });
    expect(look(20, 19, "women_lower")).toMatchObject({ engine: true, picture: true });
  });

  test("across many averages of different group sizes", () => {
    for (let men = 1; men <= 7; men++)
      for (let women = 1; women <= 7; women++)
        for (let step = -8; step <= 8; step++) {
          const m = mean(Array(men).fill(200_000));
          const w = { sum: BigInt(200_000 * women) * 95n / 100n + BigInt(step), n: women };
          const gap = { ok: true as const, gap: { num: m.sum * BigInt(w.n) - w.sum * BigInt(m.n), den: m.sum * BigInt(w.n) }, men: m, women: w, nMen: men, nWomen: women };
          expect(outsideBand(w, stripBand(m, settings))).toBe(reachesThreshold(gap, settings));
        }
  });
});

test("the band is the same width at any pay level", () => {
  const scale = payScale([10, 40]);
  const width = (pay: number) => {
    const band = stripBand(mean([pay * 10_000]), settings);
    return scale.at(ratioToPay(band.high!)) - scale.at(ratioToPay(band.low));
  };
  expect(width(12)).toBeCloseTo(width(35), 10);
  expect(scale.pay(scale.at(17.25))).toBeCloseTo(17.25, 10);
});

test("marks stack in columns and ticks stay inside the axis", () => {
  expect(stack([100, 101, 130], 9)).toEqual([{ x: 99, level: 0 }, { x: 99, level: 1 }, { x: 126, level: 0 }]);
  for (const range of [[10, 45], [19, 24], [20, 20], [0]]) {
    const s = payScale(range);
    expect(s.ticks.length).toBeGreaterThan(1);
    expect(s.ticks.every((t) => t >= s.min && t <= s.max)).toBe(true);
  }
});
