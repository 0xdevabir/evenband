import { expect, test } from "vitest";
import { breakdown, tenureGroup } from "@/engine/breakdown";
import { percentToFixed } from "@/engine/money";
import { payWorkers } from "@/engine/measures";
import { hourly } from "./fixture-a";

test("tenure groups at the end of the period", () => {
  const at = (start: string) => tenureGroup(start, "2026-12-31");
  expect(at("2025-01-01")).toBe("Under 2 years");
  expect(at("2024-12-31")).toBe("2 to under 5 years");
  expect(at("2022-01-01")).toBe("2 to under 5 years");
  expect(at("2021-12-31")).toBe("5 years and over");
});

// Site A pays 30 and site B pays 20, the same for women and men. Most men work at A.
const people = [
  { ...hourly("m1", "M", 30), location: "A" }, { ...hourly("m2", "M", 30), location: "A" }, { ...hourly("m3", "M", 20), location: "B" },
  { ...hourly("f1", "F", 30), location: "A" }, { ...hourly("f2", "F", 20), location: "B" }, { ...hourly("f3", "F", 20), location: "B" },
];

test("a gap that comes from the site disappears inside each site", () => {
  const { paid } = payWorkers(people);
  const result = breakdown(paid, "location", "2026-12-31")!;
  expect(result.groups.map((g) => [g.key, g.nWomen, g.nMen, g.gap.ok && percentToFixed(g.gap.gap)])).toEqual([["A", 1, 2, "0.00"], ["B", 2, 1, "0.00"]]);
  expect(percentToFixed(result.range!.high)).toBe("0.00");
});

test("missing values form their own group, and a missing column gives nothing", () => {
  const { paid } = payWorkers([...people, hourly("m4", "M", 25)]);
  expect(breakdown(paid, "location", "2026-12-31")!.groups.at(-1)).toMatchObject({ key: "Not given", nWomen: 0, nMen: 1, gap: { ok: false } });
  expect(breakdown(paid, "performance", "2026-12-31")).toBeNull();
});
