/** The women's average as a distance from the men's average, with the flag threshold as the shaded band. Percentages only, no pay. */
export function EvenScale({ percent, thresholdBps, max }: { percent: number; thresholdBps: number; max: number }) {
  const at = (p: number) => 50 + (Math.max(-max, Math.min(max, p)) / max) * 48;
  const threshold = thresholdBps / 100;
  const outside = Math.abs(percent) >= threshold;
  return (
    <svg aria-hidden viewBox="0 0 200 18" className="block h-[1.15rem] w-full min-w-40 print-exact" preserveAspectRatio="none">
      <rect x={at(-threshold) * 2} width={(at(threshold) - at(-threshold)) * 2} y="2" height="14" className="fill-band" />
      <line x1="4" x2="196" y1="9" y2="9" className="stroke-edge" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="100" x2="100" y1="1" y2="17" className="stroke-men" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      <line x1={at(-percent) * 2} x2={at(-percent) * 2 + 0.01} y1="9" y2="9" strokeWidth="11" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={outside ? "stroke-flag" : "stroke-women"} />
    </svg>
  );
}

export const scaleMax = (percents: number[], thresholdBps: number) =>
  Math.max((2 * thresholdBps) / 100, ...percents.map((p) => Math.ceil(Math.abs(p) + 1)));
