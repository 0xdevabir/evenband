import type { PaidWorker } from "./types.ts";

export interface QuartileBand {
  band: 1 | 2 | 3 | 4;
  /** People in the band. Fractions appear when tied pay straddles a boundary. */
  women: number;
  men: number;
  womenShare: number;
  menShare: number;
  /** Share of all women, and of all men, who are in this band. */
  ofAllWomen: number;
  ofAllMen: number;
}

export type Quartiles = { ok: true; bands: QuartileBand[] } | { ok: false; reason: "too_few_workers" };

/** Four equal groups. Extra places: 1 to Q1; 2 to Q1 and Q3; 3 to Q1, Q2 and Q3. */
export function quartileSizes(n: number): [number, number, number, number] {
  const q = Math.floor(n / 4);
  const r = n % 4;
  return [q + (r >= 1 ? 1 : 0), q + (r === 3 ? 1 : 0), q + (r >= 2 ? 1 : 0), q];
}

export function quartiles(all: PaidWorker[], ties: "proportional" | "worker_id"): Quartiles {
  const ranked = all
    .filter((w) => w.sex !== "X")
    .sort((a, b) => a.totalTicks - b.totalTicks || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (ranked.length < 4) return { ok: false, reason: "too_few_workers" };

  const counts = quartileSizes(ranked.length).map((size) => ({ left: size, women: 0, men: 0 }));
  let band = 0;
  const place = (women: number, men: number) => {
    // Fill bands in order. A tied group splits women and men by the places each band takes.
    const people = women + men;
    let remaining = people;
    while (remaining > 0) {
      while (counts[band]!.left === 0) band++;
      const take = Math.min(remaining, counts[band]!.left);
      counts[band]!.women += (women * take) / people;
      counts[band]!.men += (men * take) / people;
      counts[band]!.left -= take;
      remaining -= take;
    }
  };

  if (ties === "worker_id") {
    for (const w of ranked) place(w.sex === "F" ? 1 : 0, w.sex === "M" ? 1 : 0);
  } else {
    for (let i = 0; i < ranked.length; ) {
      let women = 0;
      let j = i;
      while (j < ranked.length && ranked[j]!.totalTicks === ranked[i]!.totalTicks) {
        if (ranked[j]!.sex === "F") women++;
        j++;
      }
      place(women, j - i - women);
      i = j;
    }
  }

  const allWomen = ranked.filter((w) => w.sex === "F").length;
  const allMen = ranked.length - allWomen;
  return {
    ok: true,
    bands: counts.map(({ women, men }, i) => ({
      band: (i + 1) as 1 | 2 | 3 | 4,
      women,
      men,
      womenShare: women / (women + men),
      menShare: men / (women + men),
      ofAllWomen: allWomen ? women / allWomen : 0,
      ofAllMen: allMen ? men / allMen : 0,
    })),
  };
}
