import type { Metadata } from "next";
import Link from "next/link";
import { formatDate } from "@/components/format";
import { ScopeCheck } from "@/components/scope-check";
import { REPORTING_TIERS } from "@/rules/directive";

export const metadata: Metadata = { title: "Scope check", description: "See when the EU Pay Transparency Directive expects your first gender pay gap report." };

export default function Check() {
  return (
    <div className="page py-10 sm:py-14">
      <h1>Do you have to report, and when?</h1>
      <p className="measure mt-4 text-lg">The Directive sets dates by number of workers. Your country&apos;s law applies them, and can be stricter. What you enter stays in this page.</p>
      <div className="mt-9"><ScopeCheck /></div>

      <section className="mt-14 border-t border-ink pt-6">
        <h2>The dates in the Directive</h2>
        <div className="scroll-x mt-3" tabIndex={0} role="region" aria-label="Reporting dates">
          <table className="ledger num max-w-3xl text-base!">
            <thead><tr><th>Workers</th><th>First report by</th><th>Then</th><th>Source</th></tr></thead>
            <tbody>
              {REPORTING_TIERS.map((t, i) => (
                <tr key={t.min}>
                  <td>{i === 0 ? `${t.min} or more` : `${t.min} to ${REPORTING_TIERS[i - 1]!.min - 1}`}</td>
                  <td>{formatDate(t.firstReport)}</td>
                  <td>{t.everyYears === 1 ? "every year" : `every ${t.everyYears} years`}</td>
                  <td>{t.article}</td>
                </tr>
              ))}
              <tr><td>Under {REPORTING_TIERS.at(-1)!.min}</td><td colSpan={2}>No duty in the Directive. National law may set one.</td><td>Article 9(5)</td></tr>
            </tbody>
          </table>
        </div>
        <p className="measure mt-4">Workers can ask about their own pay level and the average for their category whatever the size of the company (Article 7).</p>
        <p className="mt-4"><Link href="/method">How the figures are worked out</Link></p>
      </section>
    </div>
  );
}
