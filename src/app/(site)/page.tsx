import Link from "next/link";
import type { ReactNode } from "react";
import { StripLegend } from "@/components/band-strip";
import { LiveStrip } from "@/components/live-strip";
import { ScopeCheck } from "@/components/scope-check";
import type { Gap } from "@/engine/types";
import { presentGap, share } from "@/report/present";
import { percentFromBps } from "@/rules/describe";
import { DIRECTIVE_URL } from "@/rules/directive";
import { MEASURES, type MeasureLetter } from "@/rules/method";
import { sampleResults, SHOWN_BAND } from "@/sample/results";
import { demoEnabled, signupAllowed } from "@/server/env";
import { currentUser } from "@/server/session";

const STEPS = [
  { name: "Import", text: "Choose a CSV from your payroll system and say which column is which. Only the columns you match leave your browser." },
  { name: "Group", text: "Score each job on skills, effort, responsibility and working conditions. Jobs of equal value land in the same band." },
  { name: "Measures", text: "See the seven figures the Directive asks for, each with its formula and the numbers behind it." },
  { name: "Flags", text: "For each band with a gap of 5% or more, record an objective reason, or test a raise and see its yearly cost." },
  { name: "Report", text: "Print the report or save it as a PDF, download the figures as CSV, and print a version for workers." },
];

const Start = ({ signedIn }: { signedIn: boolean }) => (
  <div className="flex flex-wrap items-center gap-3">
    {signedIn ? (
      <Link href="/companies" className="btn btn-main">Go to your companies</Link>
    ) : (
      <>
        {demoEnabled() && (
          <form action="/api/demo" method="post"><button className="btn btn-main">Open the sample company</button></form>
        )}
        {signupAllowed() && <Link href="/signup" className="btn">Create an account</Link>}
      </>
    )}
  </div>
);

const Row = ({ title, id, children }: { title: string; id?: string; children: ReactNode }) => (
  <section id={id} className="page py-12 sm:py-16"><h2 className="max-w-[24ch] text-[1.7rem] leading-tight">{title}</h2>{children}</section>
);

export default async function Home() {
  const signedIn = (await currentUser()) !== null;
  const { measures: m, settings, company, people, flagged } = sampleResults();
  const threshold = percentFromBps(settings.flagThresholdBps);
  const shown = m.categories.find((c) => c.key === SHOWN_BAND)!;
  const gap = (g: Gap) => { const v = presentGap(g, settings.flagThresholdBps); return v.ok ? v.shown : "Not calculable"; };
  const quarters = m.quartiles.ok ? m.quartiles.bands : [];
  const { women, men } = m.receiving;
  const results: Record<MeasureLetter, string> = {
    a: gap(m.mean),
    b: gap(m.variableMean.all),
    c: gap(m.median),
    d: gap(m.variableMedian.all),
    e: `${share(women.received, women.of, 0)} of women, ${share(men.received, men.of, 0)} of men`,
    f: `Women are ${share(quarters[0]!.womenShare, 1, 0)} of the lowest paid quarter and ${share(quarters[3]!.womenShare, 1, 0)} of the highest`,
    g: `${flagged} of ${m.categories.length} categories reach ${threshold}`,
  };

  return (
    <>
      <section className="page grid items-end gap-x-14 gap-y-7 pb-10 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:pb-12">
        <h1 className="max-w-[17ch] text-[clamp(2.2rem,1.3rem+4.1vw,4.25rem)] leading-[1.02]">Turn a payroll file into your EU pay gap report</h1>
        <div className="space-y-5">
          <p className="text-lg">
            EvenBand works out the seven figures in the EU Pay Transparency Directive, shows which jobs of equal value have a gap of {threshold} or more, and prices the fix.
          </p>
          <Start signedIn={signedIn} />
        </div>
      </section>

      <section className="border-y border-rule bg-surface">
        <div className="page py-8 sm:py-10">
          <h2>The green band is {threshold} either side of the men&apos;s average. Drag the floor until the women&apos;s average is inside.</h2>
          <p className="mt-1.5 text-muted">
            Sample data: {shown.nWomen} women and {shown.nMen} men in {new Set(people.map((p) => p.job)).size} jobs of equal value, by hourly pay. A floor raises women and men alike.
          </p>
          <div className="mt-5"><StripLegend threshold={threshold} /></div>
          <div className="mt-3"><LiveStrip people={people} company={company} settings={{ flagThresholdBps: settings.flagThresholdBps, flagBasis: settings.flagBasis, flagDirection: settings.flagDirection }} /></div>
        </div>
      </section>

      <Row title="From file to report in five steps">
        <ol className="mt-8 grid gap-x-6 max-lg:border-l-4 max-lg:border-primary max-lg:pl-5 lg:grid-cols-5 lg:border-t-4 lg:border-primary lg:pt-4">
          {STEPS.map((s) => (
            <li key={s.name} className="max-lg:pb-6 max-lg:last:pb-0"><h3 className="text-lg">{s.name}</h3><p className="mt-1.5 max-w-[46ch]">{s.text}</p></li>
          ))}
        </ol>
      </Row>

      <section className="border-y border-rule bg-surface">
        <Row title="What the report contains">
          <p className="measure mt-3">The seven measures of Article 9(1), here for the sample company of 180 fictional workers. Each printed report also lists the method, the settings and the recorded reasons.</p>
          <div className="scroll-x mt-6" tabIndex={0} role="region" aria-label="The seven measures">
            <table className="ledger num text-base!">
              <thead><tr><th>Measure</th><th>Sample company</th></tr></thead>
              <tbody>
                {MEASURES.map((x) => (
                  <tr key={x.letter}><td className="pr-6"><span className="mr-2 text-muted">({x.letter})</span>{x.title}</td><td className="font-semibold">{results[x.letter]}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-muted">A gap is the difference as a share of the men&apos;s figure. A minus sign means women are paid more.</p>
        </Row>
      </section>

      <Row title="Do you have to report, and when?" id="scope">
        <div className="mt-6"><ScopeCheck /></div>
      </Row>

      <section className="border-t border-rule">
        <div className="page grid gap-x-14 gap-y-10 py-12 sm:py-16 lg:grid-cols-2">
          <div>
            <h2 className="text-[1.7rem] leading-tight">What happens to your data</h2>
            <ul className="mt-4 max-w-[60ch] list-disc space-y-2 pl-5">
              <li>Your browser reads the file and sends only the columns you match.</li>
              <li>Worker IDs become codes. The key stays on your computer.</li>
              <li>Pay rows are deleted after {settings.retentionDays} days, or sooner if you choose.</li>
              <li>No analytics, and no requests to other sites.</li>
              <li>The database file is not encrypted by EvenBand, so the server needs disk encryption.</li>
            </ul>
            <p className="mt-4"><Link href="/security">Read what is stored and who can see it</Link></p>
          </div>
          <div>
            <h2 className="text-[1.7rem] leading-tight">Where the rules come from</h2>
            <div className="mt-4 max-w-[60ch] space-y-3">
              <p>The rules come from <a href={DIRECTIVE_URL} target="_blank" rel="noreferrer">Directive (EU) 2023/970</a>, with the article next to each one.</p>
              <p>
                The Directive leaves some choices open, such as how to count hours. EvenBand picks a default, labels it as not confirmed, lets you change it and prints it in your report. National
                law can differ, so check it before you file.
              </p>
            </div>
            <p className="mt-4"><Link href="/method">Read every formula and open question</Link></p>
          </div>
        </div>
      </section>
    </>
  );
}
