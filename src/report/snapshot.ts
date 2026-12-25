import { flagStanding, type FlagStatus } from "../engine/flags.ts";
import type { CategoryMeasure, Measures, Receiving } from "../engine/measures.ts";
import { disclosure, isSmallGroup, otherGenderCount } from "../engine/privacy.ts";
import type { QuartileBand } from "../engine/quartiles.ts";
import type { Gap, NotCalculable } from "../engine/types.ts";
import { toCsv } from "../import/csv.ts";
import { describeSettings, STATUS_LABEL, type SettingLine } from "../rules/describe.ts";
import { factorLabel, REPS_VIEW, type RepsView } from "../rules/factors.ts";
import { measureInfo, QUARTER_NAMES, type MeasureLetter } from "../rules/method.ts";
import { NOT_LEGAL_ADVICE } from "../rules/notice.ts";
import type { Settings } from "../rules/settings.ts";
import { presentGap } from "./present.ts";

/** A gap frozen as text. Averages are null when one of them would be a single person's pay. */
export type ReportGap =
  | { ok: true; shown: string; exact: string; words: string; women: string | null; men: string | null }
  | { ok: false; reason: NotCalculable };

export interface ReportReview {
  status: FlagStatus;
  factors: string[];
  reason: string;
  repsView: string | null;
  repsDate: string | null;
  remedyNote: string | null;
  remedyDue: string | null;
  remediedAt: string | null;
  remediedNote: string | null;
}

export interface ReportCategory {
  label: string;
  women: number;
  men: number;
  small: boolean;
  flagged: boolean;
  total: ReportGap;
  basic: ReportGap;
  variable: ReportGap;
  /** Null when the category is not flagged. */
  review: ReportReview | null;
}

/** Everything a report shows, as it was when saved. Aggregates only: no worker codes and no single person's pay. */
export interface ReportPayload {
  version: 1;
  madeOn: string;
  isSample: boolean;
  company: { name: string; country: string; headcount: number };
  file: { label: string; currency: string; periodStart: string; periodEnd: string; categorySource: "file" | "scored"; categoryNote: string };
  counts: { women: number; men: number; /** In words, null when there are none. */ other: string | null; noPaidHours: number };
  /** True when averages are left out because a category has only one woman or one man. */
  averagesHidden: boolean;
  headline: "hourly" | "annual";
  gaps: { letter: "a" | "b" | "c" | "d"; hourly: ReportGap; annual: ReportGap }[];
  receiving: { women: Receiving; men: Receiving };
  quarters: { ok: true; bands: QuartileBand[] } | { ok: false; reason: NotCalculable };
  categories: ReportCategory[];
  thresholdBps: number;
  remedyMonths: number;
  smallGroupRule: Settings["smallGroupRule"];
  minGroupSize: number;
  weightsReason: string;
  settings: SettingLine[];
}

export interface StoredReview {
  factors: string[];
  reason: string;
  repsView: RepsView | null;
  repsDate: string | null;
  readyAt: string | null;
  remedyNote: string | null;
  remedyDue: string | null;
  remediedAt: string | null;
  remediedNote: string | null;
}

export interface ReportInput {
  today: string;
  company: { name: string; country: string; headcount: number; settings: Settings };
  dataset: { label: string; currency: string; periodStart: string; periodEnd: string; categorySource: "file" | "scored"; categoryNote: string | null; isSample: boolean };
  measures: Measures;
  categories: { label: string; measure: CategoryMeasure; flagged: boolean; review: StoredReview | null; remediedAt: string | null }[];
  submittedOn: string | null;
}

export function buildReport({ today, company, dataset, measures: m, categories, submittedOn }: ReportInput): ReportPayload {
  const s = company.settings;
  const base = s.variableBase;
  const single = (women: number, men: number) => women === 1 || men === 1;
  // One hidden category average could be worked back from the company average, so both go.
  const averagesHidden = single(m.counts.women, m.counts.men) || m.categories.some((c) => single(c.nWomen, c.nMen));
  const freeze = (gap: Gap, hide: boolean, unit: "hour" | "period" = "hour", per?: string): ReportGap => {
    const view = presentGap(gap, s.flagThresholdBps, unit, per);
    if (!view.ok) return { ok: false, reason: view.reason };
    // Variable pay among recipients can come down to one person even in a large group.
    const hidden = hide || single(view.nWomen, view.nMen);
    return { ok: true, shown: view.shown, exact: view.exact, words: view.words, women: hidden ? null : view.women, men: hidden ? null : view.men };
  };
  const row = (letter: "a" | "b" | "c" | "d", hourly: Gap, annual: Gap) => {
    const at = letter === "a" || letter === "b" ? "on average" : "at the median";
    return { letter, hourly: freeze(hourly, averagesHidden, "hour", `per hour ${at}`), annual: freeze(annual, averagesHidden, "period", `in the period ${at}`) };
  };

  return {
    version: 1,
    madeOn: today,
    isSample: dataset.isSample,
    company: { name: company.name, country: company.country, headcount: company.headcount },
    file: {
      label: dataset.label,
      currency: dataset.currency,
      periodStart: dataset.periodStart,
      periodEnd: dataset.periodEnd,
      categorySource: dataset.categorySource,
      categoryNote: dataset.categoryNote ?? "",
    },
    counts: {
      women: m.counts.women,
      men: m.counts.men,
      other: m.counts.other ? otherGenderCount(m.counts.other, s.minGroupSize) : null,
      noPaidHours: m.counts.noPaidHours,
    },
    averagesHidden,
    headline: s.headlinePay,
    gaps: [
      row("a", m.mean, m.annual.mean),
      row("b", m.variableMean[base], m.annual.variableMean[base]),
      row("c", m.median, m.annual.median),
      row("d", m.variableMedian[base], m.annual.variableMedian[base]),
    ],
    receiving: m.receiving,
    quarters: m.quartiles,
    categories: categories.map(({ label, measure: c, flagged, review, remediedAt }) => {
      const hide = single(c.nWomen, c.nMen);
      return {
        label,
        women: c.nWomen,
        men: c.nMen,
        small: isSmallGroup(c.nWomen, c.nMen, s.minGroupSize),
        flagged,
        total: freeze(c.total, hide),
        basic: freeze(c.base, hide),
        variable: freeze(c.variable, hide),
        review: flagged ? freezeReview(review, remediedAt, submittedOn, today, s.remedyMonths) : null,
      };
    }),
    thresholdBps: s.flagThresholdBps,
    remedyMonths: s.remedyMonths,
    smallGroupRule: s.smallGroupRule,
    minGroupSize: s.minGroupSize,
    weightsReason: s.weightsReason,
    settings: describeSettings({ ...s, periodStart: dataset.periodStart, periodEnd: dataset.periodEnd }),
  };
}

function freezeReview(r: StoredReview | null, remediedAt: string | null, submittedOn: string | null, today: string, remedyMonths: number): ReportReview {
  const at = r?.remediedAt ?? remediedAt;
  const state = r ? { ...r, remediedAt: at } : { readyAt: null, repsView: null, remedyNote: null, remedyDue: null, remediedAt: at };
  // A draft reason is not the employer's statement yet, so it stays out of the report.
  const ready = Boolean(r?.readyAt);
  return {
    status: flagStanding(state, submittedOn, today, remedyMonths).status,
    factors: ready ? r!.factors.map(factorLabel) : [],
    reason: ready ? r!.reason : "",
    repsView: ready && r!.repsView ? REPS_VIEW[r!.repsView] : null,
    repsDate: ready ? r!.repsDate : null,
    remedyNote: r?.remedyNote ?? null,
    remedyDue: r?.remedyDue ?? null,
    remediedAt: at,
    remediedNote: r?.remediedNote ?? null,
  };
}

/** Gap percentages only. The type has no field for an average, a total or a headcount. */
export type WorkerRow = { label: string } & (
  | { kind: "gaps"; total: string; basic: string; variable: string; percent: number }
  | { kind: "none"; reason: NotCalculable }
  | { kind: "restricted" }
);
export type WorkerVersion =
  | { blocked: true; categories: string[] }
  | {
      blocked: false;
      company: string;
      periodStart: string;
      periodEnd: string;
      isSample: boolean;
      /** Small categories shown because the user said national law allows no restriction. */
      warn: string[];
      rows: WorkerRow[];
    };

/** Measure (g) for all workers (Article 9(9)). */
export function workerVersion(p: ReportPayload): WorkerVersion {
  const rule = (c: ReportCategory) => (c.total.ok ? disclosure(c.women, c.men, p) : "show");
  const labels = (kind: string) => p.categories.filter((c) => rule(c) === kind).map((c) => c.label);
  const blocked = labels("blocked");
  if (blocked.length > 0) return { blocked: true, categories: blocked };
  return {
    blocked: false,
    company: p.company.name,
    periodStart: p.file.periodStart,
    periodEnd: p.file.periodEnd,
    isSample: p.isSample,
    warn: labels("warn"),
    rows: p.categories.map((c): WorkerRow => {
      if (!c.total.ok) return { label: c.label, kind: "none", reason: c.total.reason };
      if (rule(c) === "restricted") return { label: c.label, kind: "restricted" };
      const shown = (g: ReportGap) => (g.ok ? g.shown : "Not calculable");
      return { label: c.label, kind: "gaps", total: shown(c.total), basic: shown(c.basic), variable: shown(c.variable), percent: Number(c.total.exact) };
    }),
  };
}

/** The measures as a flat table. Numbers stay numbers, text is made safe for spreadsheets. */
export function reportCsv(p: ReportPayload): string {
  type Cells = (string | number | null)[];
  const name = (letter: MeasureLetter) => [`(${letter})`, measureInfo(letter).title];
  const amount = (v: string | null) => (v === null ? null : Number(v));
  const gap = (g: ReportGap): Cells => (g.ok ? [amount(g.women), amount(g.men), Number(g.exact)] : [null, null, "Not calculable"]);
  const { women, men } = p.receiving;
  const pct = (part: number, of: number) => (of ? Number(((100 * part) / of).toFixed(4)) : null);
  const round = (n: number) => Number(n.toFixed(4));

  const rows: Cells[] = [["Measure", "Name", "Group", "Pay", "Unit", "Women", "Men", "Gap in %", "Number of women", "Number of men", "Flagged"]];
  for (const g of p.gaps) {
    const pay = g.letter === "b" || g.letter === "d" ? "Variable pay" : "Total pay";
    for (const [unit, view] of [[`${p.file.currency} per hour`, g.hourly], [`${p.file.currency} in the period`, g.annual]] as const)
      rows.push([...name(g.letter), "All workers", pay, unit, ...gap(view), p.counts.women, p.counts.men, null]);
  }
  rows.push([...name("e"), "All workers", "Variable pay", "% of the group", pct(women.received, women.of), pct(men.received, men.of), null, women.received, men.received, null]);
  if (p.quarters.ok)
    for (const b of p.quarters.bands)
      rows.push([...name("f"), QUARTER_NAMES[b.band - 1]!, "Total pay", "% of the quarter", round(b.womenShare * 100), round(b.menShare * 100), null, round(b.women), round(b.men), null]);
  else rows.push([...name("f"), "All workers", "Total pay", "% of the quarter", null, null, "Not calculable", p.counts.women, p.counts.men, null]);
  for (const c of p.categories)
    for (const [pay, view] of [["Total pay", c.total], ["Basic pay", c.basic], ["Variable pay", c.variable]] as const)
      rows.push([...name("g"), c.label, pay, `${p.file.currency} per hour`, ...gap(view), c.women, c.men, pay === "Total pay" ? (c.flagged ? "Yes" : "No") : null]);

  rows.push([], ["Company", p.company.name], ["Period", `${p.file.periodStart} to ${p.file.periodEnd}`], ["Workers left out, no paid hours", p.counts.noPaidHours], ["Report saved on", p.madeOn]);
  for (const line of p.settings) rows.push(["Setting", line.label, line.value, STATUS_LABEL[line.status]]);
  rows.push([], [NOT_LEGAL_ADVICE]);
  if (p.isSample) rows.push(["Sample data. The company and the people are made up."]);
  return toCsv(rows);
}
