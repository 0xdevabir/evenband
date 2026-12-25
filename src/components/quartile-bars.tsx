import type { QuartileBand } from "@/engine/quartiles";
import { people } from "@/report/present";

const NAMES = ["Lowest paid quarter", "Lower middle quarter", "Upper middle quarter", "Highest paid quarter"];

/** Women and men in each pay quarter. Highest at the top. The numbers beside each bar are the table view. */
export function QuartileBars({ bands }: { bands: QuartileBand[] }) {
  return (
    <div>
      <p className="mb-3 flex gap-5 text-table"><SexMark sex="F" /><SexMark sex="M" /></p>
      <dl className="space-y-3">
        {[...bands].reverse().map((b) => (
          <div key={b.band} className="grid items-center gap-x-5 gap-y-1 sm:grid-cols-[10.5rem_1fr]">
            <dt>{NAMES[b.band - 1]}</dt>
            <dd>
              <span className="num flex justify-between text-table">
                <span><strong>{(b.womenShare * 100).toFixed(2)}%</strong> women <span className="text-muted">({people(b.women)})</span></span>
                <span><span className="text-muted">({people(b.men)})</span> men <strong>{(b.menShare * 100).toFixed(2)}%</strong></span>
              </span>
              <span aria-hidden className="mt-1 flex h-4 gap-0.5">
                {b.womenShare > 0 && <span className="bg-women" style={{ width: `${b.womenShare * 100}%` }} />}
                {b.menShare > 0 && <span className="men-fill flex-1" />}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Women: filled circle. Men: hollow square. The same marks are used on the band strips. */
export function SexMark({ sex, children }: { sex: "F" | "M"; children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg aria-hidden width="11" height="11" viewBox="0 0 11 11" className="shrink-0">
        {sex === "F" ? <circle cx="5.5" cy="5.5" r="5" className="fill-women" /> : <rect x="1.25" y="1.25" width="8.5" height="8.5" strokeWidth="2.5" className="fill-surface stroke-men" />}
      </svg>
      {children ?? (sex === "F" ? "Women" : "Men")}
    </span>
  );
}
