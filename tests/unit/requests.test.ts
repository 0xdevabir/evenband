import { expect, test } from "vitest";
import { payWorkers } from "@/engine/measures";
import { replyDueOn, requestState } from "@/engine/requests";
import { buildLetter, isFullYear } from "@/report/letter";
import { fixtureA } from "./fixture-a";

const { paid } = payWorkers(fixtureA());
const category = (key: string) => paid.filter((w) => w.categoryKey === key);
const worker = (id: string) => paid.find((w) => w.id === id)!;
const rule = (smallGroupRule: "unknown" | "restrict_allowed" | "no_restriction", minGroupSize = 5) => ({ smallGroupRule, minGroupSize });

test("the reply is due two months after the request, or after a number of days", () => {
  expect(replyDueOn("2026-12-31", { value: 2, unit: "months" })).toBe("2027-02-28");
  expect(replyDueOn("2026-12-25", { value: 30, unit: "days" })).toBe("2027-01-24");
  expect(replyDueOn("2026-12-25", { value: 8, unit: "days" })).toBe("2027-01-02");
});

test.each([
  ["2027-02-13", null, "open"],
  ["2027-02-14", null, "due_soon"],
  ["2027-02-28", null, "due_soon"],
  ["2027-03-01", null, "overdue"],
  ["2027-03-01", "2027-02-20", "answered"],
])("due 28 February, today %s, answered %s: %s", (today, answered, state) => {
  expect(requestState("2027-02-28", answered, today)).toBe(state);
});

test("a letter averages each person's pay for women and for men, and gives the worker's own pay", () => {
  // Category C3: women 40,000 / 20,000 / 43,000 in the period and 20 / 20 / 21.50 an hour; men 44,000 / 44,000 / 22,000 and 22 each.
  expect(buildLetter(worker("W2"), category("C3"), rule("unknown", 2))).toEqual({
    state: "ready",
    own: { period: "20000.00", hourly: "20.00", base: "20000.00", variable: "0.00" },
    averages: { shown: true, warn: false, women: { period: "34333.33", hourly: "20.50" }, men: { period: "36666.67", hourly: "22.00" } },
  });
});

test("the three small-group rules", () => {
  const c5 = category("C5");
  expect(buildLetter(worker("W5"), c5, rule("unknown"))).toEqual({ state: "blocked" });

  const restricted = buildLetter(worker("W5"), c5, rule("restrict_allowed"));
  expect(restricted).toEqual({ state: "ready", own: { period: "30500.00", hourly: "30.50", base: "30000.00", variable: "500.00" }, averages: { shown: false } });

  const open = buildLetter(worker("W5"), c5, rule("no_restriction"));
  expect(open).toMatchObject({ state: "ready", averages: { shown: true, warn: true, women: { hourly: "31.50" }, men: { hourly: "32.50" } } });
});

test("one sex, no paid hours and no category", () => {
  const women = category("C3").filter((w) => w.sex === "F");
  expect(buildLetter(worker("W1"), women, rule("unknown", 2))).toMatchObject({ averages: { shown: true, men: null } });
  const away = { ...fixtureA()[3]!, hoursHundredths: 0 };
  expect(buildLetter(away, category("C3"), rule("unknown", 2))).toMatchObject({ own: { period: "40000.00", hourly: null } });
  expect(buildLetter({ ...away, categoryKey: null }, [], rule("unknown"))).toEqual({ state: "no_category" });
});

test("only a full year may be called annual pay", () => {
  expect(isFullYear("2026-01-01", "2026-12-31")).toBe(true);
  expect(isFullYear("2027-07-01", "2028-06-30")).toBe(true);
  expect(isFullYear("2026-08-01", "2026-12-31")).toBe(false);
});
