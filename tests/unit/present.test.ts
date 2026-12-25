import { expect, test } from "vitest";
import { categoryMeasure, payWorkers } from "@/engine/measures";
import type { Gap } from "@/engine/types";
import { money, people, presentGap, share } from "@/report/present";
import { fixtureA, hourly } from "./fixture-a";

const total = (workers: Parameters<typeof payWorkers>[0]): Gap => categoryMeasure("C", payWorkers(workers).paid, { variableBase: "all" }).total;

test("Fixture A, category C3, as text", () => {
  expect(presentGap(total(fixtureA().filter((w) => w.categoryKey === "C3")), 500)).toEqual({
    ok: true, shown: "6.82%", exact: "6.8182", words: "paid 6.82% less per hour on average", men: "22.0000", women: "20.5000", nMen: 3, nWomen: 3,
  });
});

test("a gap just under the threshold never reads as the threshold", () => {
  const view = presentGap(total([hourly("m", "M", 20), hourly("f", "F", 19.0001)]), 500);
  expect(view).toMatchObject({ shown: "just under 5%", exact: "4.9995" });
});

test("no comparison keeps its reason", () => {
  expect(presentGap(total([hourly("f", "F", 20)]), 500)).toEqual({ ok: false, reason: "no_men", nMen: 0, nWomen: 1 });
});

test("amounts, shares and tied counts", () => {
  expect(money("48000.0000", "EUR")).toBe("€48,000.00");
  expect(money("22.0667", "EUR", 4)).toBe("€22.0667");
  expect(share(2, 3)).toBe("66.67%");
  expect(share(0, 0)).toBe("none");
  expect([people(3), people(4 / 3)]).toEqual(["3", "1.33"]);
});
