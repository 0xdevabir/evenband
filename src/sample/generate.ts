import { addDays, daysInclusive } from "../engine/dates.ts";
import type { Levels } from "../engine/scoring.ts";

/**
 * 180 fictional workers. The gaps are designed so that each situation the app handles appears once:
 * see `situation` below and tests/unit/sample.test.ts. Same seed, same file, every time.
 */
const SEED = 2_026;
export const SAMPLE_PERIOD = { periodStart: "2026-01-01", periodEnd: "2026-12-31" };
export const SAMPLE_SITES = ["River site", "North site"] as const;

const levels = (skills: number, effort: number, responsibility: number, conditions: number): Levels => ({ skills, effort, responsibility, conditions });

/** Scores used in the sample workspace, so a visitor sees results at once. */
export const SAMPLE_JOBS: Record<string, Levels> = {
  "Packing helper": levels(1, 2, 1, 1),
  Packer: levels(2, 2, 1, 2),
  Cleaner: levels(1, 3, 1, 2),
  "Machine operator": levels(2, 3, 2, 2),
  "Forklift driver": levels(2, 2, 2, 3),
  "Customer service agent": levels(3, 3, 2, 1),
  "HR officer": levels(3, 3, 4, 1),
  Accountant: levels(4, 2, 3, 1),
  "Maintenance engineer": levels(4, 3, 3, 3),
  "Food technologist": levels(4, 3, 4, 2),
  "Account manager": levels(4, 4, 4, 1),
  "Shift manager": levels(4, 4, 4, 3),
  "Finance manager": levels(5, 4, 5, 1),
  "Head of department": levels(5, 4, 5, 3),
};

interface Group {
  situation: string;
  /** Men's average pay per hour before the site effect. */
  hourly: number;
  /** How much less women earn, before the site effect. */
  gap: number;
  women: { job: string; n: number }[];
  men: { job: string; n: number }[];
  /** Extra pay at the River site, and how many of each sex work there. Half of each if not given. */
  site?: { extra: number; women: number; men: number };
}

const GROUPS: Group[] = [
  { situation: "Only women", hourly: 9.4, gap: 0, women: [{ job: "Packing helper", n: 11 }], men: [] },
  {
    situation: "Between 4.5% and 5%, so not flagged", hourly: 11.2, gap: 0.048,
    women: [{ job: "Packer", n: 11 }, { job: "Cleaner", n: 9 }], men: [{ job: "Packer", n: 10 }, { job: "Cleaner", n: 4 }],
  },
  {
    situation: "Flagged, and no factor explains it", hourly: 14.1, gap: 0.078,
    women: [{ job: "Customer service agent", n: 17 }, { job: "Machine operator", n: 9 }],
    men: [{ job: "Machine operator", n: 13 }, { job: "Forklift driver", n: 11 }],
  },
  {
    situation: "Fewer than 5 men", hourly: 17, gap: 0.015,
    women: [{ job: "HR officer", n: 6 }, { job: "Accountant", n: 7 }], men: [{ job: "Accountant", n: 4 }],
  },
  {
    situation: "Flagged, and explained by site", hourly: 20.5, gap: 0.004,
    women: [{ job: "Food technologist", n: 8 }, { job: "Account manager", n: 6 }],
    men: [{ job: "Maintenance engineer", n: 12 }, { job: "Account manager", n: 8 }],
    site: { extra: 0.2, women: 5, men: 15 },
  },
  {
    situation: "Flagged, and women are paid more", hourly: 26, gap: -0.062,
    women: [{ job: "Finance manager", n: 8 }], men: [{ job: "Shift manager", n: 10 }],
  },
  {
    situation: "A small gap", hourly: 36, gap: 0.019,
    women: [{ job: "Head of department", n: 5 }], men: [{ job: "Head of department", n: 11 }],
  },
];

export const SAMPLE_HEADER = [
  "Employee ID", "Gender", "Job title", "Location", "Start date", "Performance rating",
  "Weekly hours", "Unpaid absence hours", "Basic pay", "Bonus", "Shift allowance",
] as const;

/** Small seeded generator (mulberry32). */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function sampleRows(): (string | number)[][] {
  const next = random(SEED);
  const shuffle = <T>(items: T[]) => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [items[i], items[j]] = [items[j]!, items[i]!];
    }
    return items;
  };
  /** Evenly spaced from -1 to 1, so the average is 0 whatever the order. */
  const spread = (n: number) => shuffle(Array.from({ length: n }, (_, i) => (2 * i) / (n - 1) - 1));
  const cycle = <T>(items: readonly T[], n: number) => shuffle(Array.from({ length: n }, (_, i) => items[i % items.length]!));

  const people: (string | number)[][] = [];
  for (const group of GROUPS) {
    for (const sex of ["F", "M"] as const) {
      const jobs = (sex === "F" ? group.women : group.men).flatMap(({ job, n }) => Array<string>(n).fill(job));
      const n = jobs.length;
      const atRiver = group.site ? (sex === "F" ? group.site.women : group.site.men) : Math.ceil(n / 2);
      const sites = shuffle(Array.from({ length: n }, (_, i) => (i < atRiver ? SAMPLE_SITES[0] : SAMPLE_SITES[1])));
      const ratings = cycle(["Meets", "Exceeds", "Meets", "Developing"], n);
      const years = cycle([0.6, 1, 3, 4, 7, 11], n);
      const noise = spread(n);
      const variable = cycle(sex === "F" ? [0.05, 0, 0.03, 0] : [0.08, 0.05, 0, 0.04, 0], n);
      const weeklyHours = cycle(sex === "F" ? [32, 40, 40, 24, 40, 40, 20, 40, 40, 40] : [40, 40, 40, 40, 40, 40, 40, 40, 40, 32], n);

      jobs.forEach((job, i) => {
        const siteEffect = group.site && sites[i] === SAMPLE_SITES[0] ? 1 + group.site.extra : 1;
        const hourly = group.hourly * (sex === "F" ? 1 - group.gap : 1) * siteEffect * (1 + 0.055 * noise[i]!);
        const weekly = weeklyHours[i]!;
        const startDate = addDays("2027-01-01", -Math.round(years[i]! * 365 + next() * 300));
        const from = startDate > SAMPLE_PERIOD.periodStart ? startDate : SAMPLE_PERIOD.periodStart;
        const unpaid = next() < 0.04 ? weekly * 6 : 0;
        const pay = hourly * ((weekly * daysInclusive(from, SAMPLE_PERIOD.periodEnd)) / 7 - unpaid);
        const extra = Math.round(pay * variable[i]!);
        const shiftWork = group.hourly < 16;
        people.push([
          sex, job, sites[i]!, startDate, ratings[i]!, weekly, unpaid,
          Math.round(pay) - extra, shiftWork ? 0 : extra, shiftWork ? extra : 0,
        ]);
      });
    }
  }
  return shuffle(people).map((row, i) => [`E${1001 + i}`, ...row]);
}
