"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { payScale, stack } from "@/engine/strip";
import { money } from "@/report/present";

export interface StripPerson {
  code: string;
  job: string;
  sex: "F" | "M";
  /** Hourly pay in currency units. */
  total: number;
  basic: number;
  variable: number;
}

export interface StripData {
  people: StripPerson[];
  /** Null when a sex is missing or there is nothing to compare. */
  averages: { men: number; women: number; low: number; high: number | null; label: string; flagged: boolean } | null;
  currency: string;
  /** Everything the picture says, for people who cannot see it. */
  summary: string;
}

const MARK = 9;
const PAD = 14;

/** Women above the pay line, men below it, with the threshold band around the men's average. */
export function BandStrip({ data, domain }: { data: StripData; domain?: number[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current!;
    const watch = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const { people, averages, currency } = data;
  const layout = useMemo(() => {
    const scale = payScale(domain ?? [...people.map((p) => p.total), ...(averages ? [averages.men, averages.women, averages.low, averages.high ?? averages.men] : [])]);
    const inner = width - 2 * PAD;
    const x = (pay: number) => PAD + scale.at(pay) * inner;
    const place = (sex: "F" | "M") => {
      const list = people.map((p, index) => ({ p, index })).filter(({ p }) => p.sex === sex);
      const spots = stack(list.map(({ p }) => x(p.total)), MARK);
      return list.map(({ index }, i) => ({ index, ...spots[i]! }));
    };
    const [women, men] = [place("F"), place("M")];
    const high = (marks: { level: number }[]) => marks.reduce((most, m) => Math.max(most, m.level + 1), 0);
    // Very full columns overlap instead of growing without limit.
    const step = (marks: { level: number }[]) => Math.min(MARK, 126 / Math.max(1, high(marks)));
    const [up, down] = [step(women), step(men)];
    const top = 30;
    const line = top + Math.max(12, high(women) * up) + 8;
    const bottom = line + Math.max(12, high(men) * down) + 10;
    const marks = [
      ...women.map((m) => ({ ...m, sex: "F" as const, y: line - 7 - m.level * up })),
      ...men.map((m) => ({ ...m, sex: "M" as const, y: line + 7 + m.level * down })),
    ];
    const ticks: number[] = [];
    for (const t of scale.ticks) if (!ticks.length || x(t) - x(ticks[ticks.length - 1]!) >= 46) ticks.push(t);
    return { x, line, top, bottom, marks, ticks };
  }, [people, averages, domain, width]);

  const { x, line, top, bottom, marks, ticks } = layout;
  const shown = hover ?? pinned;
  const person = shown === null ? null : people[shown];

  function nearest(event: React.PointerEvent<SVGSVGElement>): number | null {
    const rect = event.currentTarget.getBoundingClientRect();
    const [px, py] = [((event.clientX - rect.left) * width) / rect.width, event.clientY - rect.top];
    let best: { index: number; d: number } | null = null;
    for (const m of marks) {
      const d = Math.hypot(m.x - px, m.y - py);
      if (d < 16 && (!best || d < best.d)) best = { index: m.index, d };
    }
    return best?.index ?? null;
  }

  return (
    <div>
      <div ref={box}>
        <svg
          role="img"
          aria-label={data.summary}
          viewBox={`0 0 ${width} ${bottom + 20}`}
          className="block h-auto w-full touch-pan-y select-none text-[12px]"
          onPointerMove={(e) => e.pointerType === "mouse" && setHover(nearest(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => setPinned(nearest(e as unknown as React.PointerEvent<SVGSVGElement>))}
        >
          {averages && (
            <rect
              x={x(averages.low)} y={top} height={bottom - top}
              width={Math.max(0, (averages.high === null ? width - PAD : x(averages.high)) - x(averages.low))}
              className="fill-band" style={{ printColorAdjust: "exact" }}
            />
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={line - 3} y2={line + 3} className="stroke-edge" />
              <text x={x(t)} y={bottom + 15} textAnchor="middle" className="num fill-muted">{money(String(t), currency, Number.isInteger(t) ? 0 : 2)}</text>
            </g>
          ))}
          <line x1={PAD - 6} x2={width - PAD + 6} y1={line} y2={line} className="stroke-ink" />
          <Marks marks={marks} />
          {marks.filter((m) => m.index === shown).map((m) => (
            <circle key="ring" cx={m.x} cy={m.y} r="8" className="fill-none stroke-ink" strokeWidth="2" />
          ))}
          {averages && <Averages averages={averages} x={x} line={line} top={top} bottom={bottom} width={width} />}
        </svg>
      </div>
      <p className="num min-h-6 text-table" aria-live={pinned === null ? undefined : "polite"}>
        {person && (
          <>
            <strong>{person.code}</strong>, {person.job}, {person.sex === "F" ? "woman" : "man"}: {money(String(person.total), currency)} an hour
            ({money(String(person.basic), currency)} basic, {money(String(person.variable), currency)} variable)
          </>
        )}
      </p>
    </div>
  );
}

function Marks({ marks }: { marks: { index: number; sex: "F" | "M"; x: number; y: number }[] }) {
  return marks.map((m) =>
    m.sex === "F" ? (
      <circle key={m.index} cx={m.x} cy={m.y} r="3.9" className="fill-women" />
    ) : (
      <rect key={m.index} x={m.x - 3} y={m.y - 3} width="6" height="6" strokeWidth="1.6" className="fill-surface stroke-men" />
    ),
  );
}

function Averages({ averages, x, line, top, bottom, width }: { averages: NonNullable<StripData["averages"]>; x: (pay: number) => number; line: number; top: number; bottom: number; width: number }) {
  const [men, women] = [x(averages.men), x(averages.women)];
  const [left, right] = [Math.min(men, women), Math.max(men, women)];
  const tone = averages.flagged ? "stroke-flag" : "stroke-ink";
  // The label sits right of the bracket unless that would run off the picture.
  const after = right + 8 + averages.label.length * 7 < width;
  return (
    <g>
      <line x1={men} x2={men} y1={top - 12} y2={bottom} strokeWidth="2" className="stroke-men" />
      <line x1={women} x2={women} y1={top - 12} y2={line} strokeWidth="1.5" strokeDasharray="3 2" className="stroke-women" />
      <path d={`M${women} ${line - 8}l7 8l-7 8l-7 -8z`} strokeWidth="2" className="fill-women stroke-surface" />
      <path d={`M${left} ${top - 12}H${right}`} strokeWidth="2" className={tone} />
      <text x={after ? right + 8 : left - 8} y={top - 8} textAnchor={after ? "start" : "end"} className={`num text-[13px] font-semibold ${averages.flagged ? "fill-flag" : "fill-ink"}`}>
        {averages.label}
      </text>
    </g>
  );
}

export function StripLegend({ threshold }: { threshold: string }) {
  const item = "inline-flex items-center gap-1.5";
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-table">
      <li className={item}><svg aria-hidden width="10" height="10"><circle cx="5" cy="5" r="4.5" className="fill-women" /></svg>A woman</li>
      <li className={item}><svg aria-hidden width="10" height="10"><rect x="1.2" y="1.2" width="7.6" height="7.6" strokeWidth="2" className="fill-surface stroke-men" /></svg>A man</li>
      <li className={item}><svg aria-hidden width="14" height="14"><path d="M7 0l7 7l-7 7l-7 -7z" className="fill-women" /></svg>Women&apos;s average</li>
      <li className={item}><svg aria-hidden width="6" height="16"><path d="M3 0V16" strokeWidth="2" className="stroke-men" /></svg>Men&apos;s average</li>
      <li className={item}><span aria-hidden className="h-3.5 w-6 bg-band" />Within {threshold} of the men&apos;s average</li>
    </ul>
  );
}
