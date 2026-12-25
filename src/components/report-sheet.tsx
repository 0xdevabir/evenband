import type { ReactNode } from "react";
import type { NotCalculable } from "@/engine/types";
import { money, NOT_CALCULABLE, people, share } from "@/report/present";
import type { ReportCategory, ReportGap, ReportPayload } from "@/report/snapshot";
import { countryName } from "@/rules/countries";
import { DIRECTIVE_URL, REPORT_CHECKLIST } from "@/rules/directive";
import { STATUS_TEXT } from "@/rules/flag-text";
import { measureInfo, MEASURES, QUARTER_NAMES } from "@/rules/method";
import { NOT_LEGAL_ADVICE } from "@/rules/notice";
import { EvenScale, scaleMax } from "./even-scale";
import { formatDate, plural } from "./format";
import { SexMark } from "./quartile-bars";
import { SettingsUsed } from "./settings-used";

const none = (reason: NotCalculable) => `Not calculable: ${NOT_CALCULABLE[reason]}`;

/** The top of every printed document. */
export function SheetHead({ title, lines, sample, sensitive }: { title: string; lines: ReactNode; sample: boolean; sensitive?: boolean }) {
  return (
    <header className="border-b-2 border-ink pb-5">
      {(sensitive || sample) && (
        <p className="mb-5 flex flex-wrap gap-3 font-semibold">
          {sensitive && <span className="border border-ink px-2 py-0.5">Contains sensitive data</span>}
          {sample && <span className="border border-ink px-2 py-0.5">Sample data, not a real company</span>}
        </p>
      )}
      <h1>{title}</h1>
      <div className="mt-3">{lines}</div>
    </header>
  );
}

export const SheetFoot = () => <p className="mt-10 border-t border-ink pt-3 text-table">{NOT_LEGAL_ADVICE}</p>;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-9"><h2>{title}</h2><div className="mt-3">{children}</div></section>
);

/** The full report, drawn only from the saved payload. */
export function ReportSheet({ title, payload: p, confirmedBy, confirmedAt, submittedOn, remedyBy }: {
  title: string; payload: ReportPayload; confirmedBy: string | null; confirmedAt: string | null; submittedOn: string | null; remedyBy: string | null;
}) {
  const { currency } = p.file;
  const cash = (amount: string | null) => (amount === null ? "Left out" : money(amount, currency));
  const flagged = p.categories.filter((c) => c.flagged);
  const hiddenIn = p.categories.filter((c) => c.total.ok && c.total.women === null).map((c) => c.label);
  const max = scaleMax(p.categories.flatMap((c) => (c.total.ok ? [Number(c.total.exact)] : [])), p.thresholdBps);
  const head = p.gaps[0]![p.headline];

  return (
    <article className="sheet">
      <SheetHead
        title={title}
        sensitive
        sample={p.isSample}
        lines={
          <>
            <p className="head text-lg">{p.company.name}, {countryName(p.company.country)}</p>
            <p className="mt-1">
              Reference period {formatDate(p.file.periodStart)} to {formatDate(p.file.periodEnd)}. Total headcount {p.company.headcount.toLocaleString("en-GB")}.
              Report saved on {formatDate(p.madeOn)}{submittedOn && `, submitted on ${formatDate(submittedOn)}`}.
            </p>
          </>
        }
      />

      <p className="head mt-7 max-w-[26ch] text-[1.7rem] leading-[1.12]">
        {head.ok ? `Women are ${head.words}.` : `${none(head.reason)}.`}
      </p>
      <p className="measure mt-3">
        The figures cover {plural(p.counts.women, "woman", "women")} and {plural(p.counts.men, "man", "men")}.{" "}
        {flagged.length > 0
          ? `${plural(flagged.length, "category", "categories")} of workers ${flagged.length === 1 ? "has" : "have"} a gap of ${p.thresholdBps / 100}% or more.`
          : `No category of workers has a gap of ${p.thresholdBps / 100}% or more.`}
      </p>

      <Section title="The seven measures">
        <div className="scroll-x">
          <table className="ledger">
            <thead><tr><th colSpan={2}>Measure</th><th className="r">Women</th><th className="r">Men</th><th className="r">Gap</th></tr></thead>
            <tbody>
              {p.gaps.flatMap(({ letter, hourly, annual }) => {
                const both = [["Per hour", hourly], ["In the period", annual]] as const;
                return (p.headline === "annual" ? [...both].reverse() : both).map(([name, g], i) => (
                  <tr key={letter + name}>
                    <td className="w-8">{i === 0 && `(${letter})`}</td>
                    <td>{i === 0 && <strong className="block">{measureInfo(letter).title}</strong>}<span className="text-muted">{name}</span></td>
                    {g.ok ? (
                      <><td className="r">{cash(g.women)}</td><td className="r">{cash(g.men)}</td><td className="r whitespace-nowrap font-semibold">{g.shown}</td></>
                    ) : (
                      <td className="r" colSpan={3}>{none(g.reason)}</td>
                    )}
                  </tr>
                ));
              })}
              <tr>
                <td>(e)</td>
                <td><strong className="block">{measureInfo("e").title}</strong><span className="text-muted">Share of each sex</span></td>
                <td className="r">{share(p.receiving.women.received, p.receiving.women.of)}</td>
                <td className="r">{share(p.receiving.men.received, p.receiving.men.of)}</td>
                <td />
              </tr>
              {p.quarters.ok ? (
                [...p.quarters.bands].reverse().map((b, i) => (
                  <tr key={b.band}>
                    <td>{i === 0 && "(f)"}</td>
                    <td>{i === 0 && <strong className="block">{measureInfo("f").title}</strong>}<span className="text-muted">{QUARTER_NAMES[b.band - 1]}</span></td>
                    <td className="r">{(b.womenShare * 100).toFixed(2)}% <span className="text-muted">({people(b.women)})</span></td>
                    <td className="r">{(b.menShare * 100).toFixed(2)}% <span className="text-muted">({people(b.men)})</span></td>
                    <td />
                  </tr>
                ))
              ) : (
                <tr><td>(f)</td><td><strong>{measureInfo("f").title}</strong></td><td className="r" colSpan={3}>{none(p.quarters.reason)}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {p.averagesHidden && (
          <p className="measure mt-3 text-table">
            Averages are left out where they would show one person&apos;s pay{hiddenIn.length > 0 && ` (${hiddenIn.join(", ")})`}. The company averages are left out too, because that pay could be worked back from them.
          </p>
        )}
      </Section>

      <Section title="(g) Gap by category of workers">
        <p className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-table">
          <span>The shaded band is {p.thresholdBps / 100}% on each side of the men&apos;s average, the upright line. The dot is the women&apos;s average.</span>
        </p>
        <div className="scroll-x">
          <table className="ledger">
            <thead>
              <tr>
                <th>Category</th><th className="r"><SexMark sex="F" /></th><th className="r"><SexMark sex="M" /></th>
                <th className="r">Women&apos;s average per hour</th><th className="r">Men&apos;s average per hour</th><th className="r">Basic gap</th><th className="r">Variable gap</th><th className="r">Total gap</th><th className="w-40">Total gap drawn</th>
              </tr>
            </thead>
            <tbody>
              {p.categories.map((c) => (
                <tr key={c.label}>
                  <td className="font-semibold">{c.label}</td>
                  <td className="r">{c.women}</td>
                  <td className="r">{c.men}</td>
                  {c.total.ok ? (
                    <>
                      <td className="r">{cash(c.total.women)}</td>
                      <td className="r">{cash(c.total.men)}</td>
                      <td className="r">{gapOnly(c.basic)}</td>
                      <td className="r">{gapOnly(c.variable)}</td>
                      <td className={`r font-semibold ${c.flagged ? "text-flag" : ""}`}>{c.flagged && <span className="block text-table">Flagged</span>}<span className="whitespace-nowrap">{c.total.shown}</span></td>
                      <td className="align-middle!"><EvenScale percent={Number(c.total.exact)} thresholdBps={p.thresholdBps} max={max} /></td>
                    </>
                  ) : (
                    <td colSpan={6} className="text-muted">{none(c.total.reason)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="measure mt-3 text-table">
          {p.file.categorySource === "file"
            ? `The categories came with the payroll file.${p.file.categoryNote ? ` Method given: ${p.file.categoryNote}` : ""}`
            : "Jobs were scored on skills, effort, responsibility and working conditions, and jobs with similar scores form one category."}
          {p.weightsReason && p.file.categorySource === "scored" && ` Why the weights differ: ${p.weightsReason}`}
        </p>
      </Section>

      {flagged.length > 0 && (
        <Section title="Flagged categories">
          <div className="divide-y divide-rule border-y border-rule">{flagged.map((c) => <Flagged key={c.label} category={c} />)}</div>
          <p className="measure mt-3 text-table">
            Reasons are the employer&apos;s own statements. EvenBand records them and does not judge them.
            {remedyBy && ` Gaps without a justified reason are to be remedied by ${formatDate(remedyBy)}, ${plural(p.remedyMonths, "month")} after submission (Article 10(1)(c)).`}
          </p>
        </Section>
      )}

      <Section title="Who is left out">
        {p.counts.noPaidHours === 0 && !p.counts.other && <p>Nobody. Everyone in the file is in the figures.</p>}
        {p.counts.noPaidHours > 0 && <p className="measure">{plural(p.counts.noPaidHours, "worker")} with no paid hours in the period after absence, so no hourly pay can be worked out.</p>}
        {p.counts.other && <p className="measure">Workers recorded with another gender or none ({p.counts.other}). The measures compare women and men (Article 9(1)).</p>}
      </Section>

      <Section title="How the figures are worked out">
        <dl className="space-y-2.5">
          {MEASURES.map((m) => (
            <div key={m.letter} className="keep grid grid-cols-[2rem_1fr] text-table"><dt>({m.letter})</dt><dd className="max-w-[80ch]"><strong>{m.title}.</strong> {m.how}</dd></div>
          ))}
        </dl>
        <p className="measure mt-3 text-table">Nothing is rounded until it is shown. Source: <a href={DIRECTIVE_URL}>Directive (EU) 2023/970</a>, Articles 3 and 9.</p>
        <h3 className="mb-2 mt-6">Every setting used</h3>
        <SettingsUsed lines={p.settings} />
      </Section>

      <Section title="What else has to happen">
        <dl className="space-y-2.5">
          {REPORT_CHECKLIST.map((item) => (
            <div key={item.article} className="keep grid gap-x-4 text-table sm:grid-cols-[7rem_1fr] print:grid-cols-[7rem_1fr]"><dt className="font-semibold">{item.article}</dt><dd className="max-w-[80ch]">{item.text}</dd></div>
          ))}
        </dl>
      </Section>

      <div className="keep">
        <Section title="Management confirmation">
          <p className="measure">Management confirms that this information is accurate, after consulting the workers&apos; representatives (Article 9(6)).</p>
          <dl className="mt-6 grid grid-cols-2 gap-8">
            <div className="border-t border-ink pt-1.5"><dt className="text-table text-muted">Name</dt><dd className="min-h-7 font-semibold">{confirmedBy}</dd></div>
            <div className="border-t border-ink pt-1.5"><dt className="text-table text-muted">Date</dt><dd className="min-h-7 font-semibold">{confirmedAt && formatDate(confirmedAt)}</dd></div>
          </dl>
        </Section>
      </div>
      <SheetFoot />
    </article>
  );
}

const gapOnly = (g: ReportGap) => (g.ok ? <span className="whitespace-nowrap">{g.shown}</span> : "Not calculable");

function Flagged({ category: c }: { category: ReportCategory }) {
  const r = c.review!;
  return (
    <div className="keep py-4">
      <h3>{c.label}: {STATUS_TEXT[r.status]}</h3>
      {c.total.ok && <p className="mt-1">Women are {c.total.words}.</p>}
      <dl className="mt-2 space-y-1.5">
        {r.factors.length > 0 && <Line name="Reason based on">{r.factors.join(", ")}</Line>}
        {r.reason && <Line name="Reason">{r.reason}</Line>}
        {r.repsView && <Line name="Workers' representatives">{r.repsView}{r.repsDate && ` on ${formatDate(r.repsDate)}`}</Line>}
        {r.remedyNote && <Line name="Remedy">{r.remedyNote}{r.remedyDue && ` Due ${formatDate(r.remedyDue)}.`}</Line>}
        {r.remediedAt && <Line name="Done">{formatDate(r.remediedAt)}{r.remediedNote && `: ${r.remediedNote}`}</Line>}
        {!r.reason && !r.remedyNote && !r.remediedAt && <p>No reason or remedy was recorded when this report was saved.</p>}
      </dl>
    </div>
  );
}

const Line = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="grid gap-x-5 sm:grid-cols-[13rem_1fr] print:grid-cols-[13rem_1fr]"><dt className="text-muted">{name}</dt><dd className="whitespace-pre-line">{children}</dd></div>
);
