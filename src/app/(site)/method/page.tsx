import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate } from "@/components/format";
import { COUNTRIES, countryNote, NOTES_CHECKED_ON } from "@/rules/countries";
import { CRITERIA_TEXT, EIGE_URL } from "@/rules/criteria";
import { describeSettings, STATUS_LABEL } from "@/rules/describe";
import { DIRECTIVE_READ_ON, DIRECTIVE_URL, VARIABLE_PAY_EXAMPLES } from "@/rules/directive";
import { MEASURES } from "@/rules/method";
import { CRITERIA, defaultSettings } from "@/rules/settings";

export const metadata: Metadata = { title: "Method and sources", description: "Every formula, default and source EvenBand uses, and what is still open." };

const FAQ_PDF = "https://commission.europa.eu/document/download/828ecf2a-e13d-4346-bdca-7eccbbfe28d3_en?filename=FAQs%20on%20the%20pay%20transparency%20Directive%20%28EU%29_2023_970.pdf";
const SECONDARY = [
  { name: "UK guidance on gender pay gap calculations", url: "https://www.gov.uk/guidance/making-your-gender-pay-gap-calculations", use: "Used as a model for uneven pay quarters, equal pay on a quarter line, and the option to count only people with variable pay. It is not EU law." },
  { name: "Norton Rose Fulbright, 2026", url: "https://www.nortonrosefulbright.com/en-fr/insights/publications/2026/02/eu-pay-transparency-creating-clarity-on-pay-and-comparison-methodologies", use: "Summary of the German expert commission, which accepts contracted hours." },
  { name: "Ogletree, 2026", url: "https://ogletree.com/insights-resources/blog-posts/european-commission-pay-transparency-directive-faqs-leave-some-issues-unaddressed/", use: "Summary of the Commission FAQ." },
  { name: "L&E Global, September 2026", url: "https://leglobal.law/2026/09/25/european-commission-clarifies-the-pay-transparency-directive-in-a-faq/", use: "Summary of the Commission FAQ." },
  { name: "EIGE guidelines on gender-neutral job evaluation", url: EIGE_URL, use: "A full job evaluation method. The scoring in EvenBand is a first pass." },
];

const Part = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section id={id} className="grid scroll-mt-6 gap-x-10 gap-y-4 border-t border-rule py-8 lg:grid-cols-[16rem_minmax(0,1fr)]"><h2>{title}</h2><div className="min-w-0 space-y-4">{children}</div></section>
);
const PARTS = [["hourly", "Hourly pay"], ["measures", "The seven measures"], ["flag", "The 5% flag"], ["jobs", "Job scores"], ["requests", "Requests from workers"], ["defaults", "Defaults"], ["open", "What we could not confirm"], ["sources", "Sources"]] as const;
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function Method() {
  const settings = defaultSettings();
  const lines = describeSettings(settings).filter((l) => l.key !== "firstReportDate" && l.key !== "periodStart");
  const open = lines.filter((l) => l.status === "unconfirmed");
  const noted = COUNTRIES.filter((c) => countryNote(c.code));

  return (
    <div className="page py-10 sm:py-14">
      <h1>How every figure is worked out</h1>
      <p className="measure mt-4 text-lg">
        Rules marked with an article come from <Out href={DIRECTIVE_URL}>Directive (EU) 2023/970</Out>, read on {formatDate(DIRECTIVE_READ_ON)}. Where the Directive does not settle something,
        EvenBand uses a default, says so, and lets you change it.
      </p>
      <nav aria-label="On this page" className="mb-10 mt-6 flex flex-wrap gap-x-5 gap-y-1.5">
        {PARTS.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}
      </nav>

      <Part id="hourly" title="Hourly pay">
        <p className="measure"><strong>Hourly pay = (basic pay + variable pay) / paid hours.</strong> It is worked out for each person first, then averaged. Part-time workers count as one person each, and their pay is never scaled up.</p>
        <p className="measure">
          Dividing the total pay of a group by its total hours is a different sum, because it counts full-time workers more. In our test file of ten people the average of hourly pay gives a gap of
          4.96%, and the total method gives 6.95%.
        </p>
        <p className="measure">
          Paid hours come from the file, or from weekly hours x days employed in the period / 7. Unpaid absence is taken off, so unpaid leave does not look like low pay. Someone with no paid hours
          left is listed and left out.
        </p>
        <p className="measure">Pay is held in cents and hourly pay to four decimals. Nothing else is rounded before it is shown.</p>
        <p className="measure">Variable pay can include {VARIABLE_PAY_EXAMPLES.join(", ")} (Recital 21). You choose the columns.</p>
      </Part>

      <Part id="measures" title="The seven measures (Article 9(1))">
        <dl className="max-w-5xl">
          {MEASURES.map((m) => (
            <div key={m.letter} className="grid gap-x-8 border-b border-rule py-3 md:grid-cols-[18rem_minmax(0,1fr)]">
              <dt className="font-semibold"><span className="mr-2 font-normal text-muted">({m.letter})</span>{m.title}</dt><dd>{m.how}</dd>
            </div>
          ))}
        </dl>
        <p className="measure">The difference is always divided by the men&apos;s figure, also when women are paid more. The result then has a minus sign.</p>
        <p className="measure">If a group has no women, no men, or a men&apos;s figure of 0, EvenBand says that the gap cannot be calculated and why.</p>
        <p className="measure">People recorded with another gender, or none, count in the total number of workers. The measures are defined for women and men, so they are left out of those.</p>
      </Part>

      <Part id="flag" title="The 5% flag (Article 10)">
        <p className="measure">A category is flagged when the gap is at least 5%. Exactly 5% counts. The test uses exact whole numbers, so 4.9995% is shown as &quot;just under 5%&quot; and is not flagged.</p>
        <p className="measure">
          The Directive says a joint pay assessment is needed when a category has such a gap, the employer has not justified it on objective, gender-neutral criteria, and it was not remedied within six
          months of submitting the report. EvenBand keeps your reasons and dates. It does not judge them.
        </p>
      </Part>

      <Part id="jobs" title="Job scores (Article 4(4))">
        <p className="measure">The Directive names four criteria: {CRITERIA.map((c) => CRITERIA_TEXT[c].label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}. It sets no points, weights or band widths. These are ours:</p>
        <p className="measure">Each job gets a level from 1 to 5 on each criterion. Points = the sum of weight x level, from 100 to 500. A new band starts every {settings.bandWidth} points, up to band 8. All jobs in one band form one category.</p>
        <p className="measure">Agree the scores with workers&apos; representatives where you have them. For a full method, see the <Out href={EIGE_URL}>EIGE guidelines</Out>.</p>
      </Part>

      <Part id="requests" title="Requests from workers (Article 7)">
        <p className="measure">Workers can ask in writing for their own pay level and the average pay levels of women and men in their category. The reply is due within two months of the request, and workers are told about this right every year.</p>
        <p className="measure">
          Countries may decide that figures that would show one person&apos;s pay go only to representatives, the labour inspectorate or the equality body (Article 12(3)). That depends on national
          law, so EvenBand asks you to choose the rule before it writes such a letter.
        </p>
      </Part>

      <Part id="defaults" title="Defaults">
        <p className="measure">You can change these for each company. Every report prints the ones it used.</p>
        <div className="scroll-x" tabIndex={0} role="region" aria-label="Defaults">
          <table className="ledger num min-w-[44rem]">
            <thead><tr><th>Setting</th><th>Default</th><th>Where it comes from</th></tr></thead>
            <tbody>{lines.map((l) => <tr key={l.key}><td className="font-semibold">{l.label}</td><td>{l.value}</td><td>{STATUS_LABEL[l.status]}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="measure">The reference period and the reporting dates start from the Directive and depend on national law.</p>
      </Part>

      <Part id="open" title="What we could not confirm">
        <ul className="measure list-disc space-y-3 pl-5">
          <li><strong>The Commission FAQ of 6 August 2026.</strong> We could not open the text of <Out href={FAQ_PDF}>the PDF</Out> and only read summaries by law firms. They do not mention hours, equal pay on a quarter line, people with no bonus, or the direction of the 5% test. Read the FAQ before you rely on those defaults.</li>
          <li><strong>{open.length} defaults</strong>, marked &quot;{STATUS_LABEL.unconfirmed}&quot; in the table above.</li>
          <li><strong>National law.</strong> We have notes for {noted.length} countries, taken from law and advisory firms on {formatDate(NOTES_CHECKED_ON)} and not checked against the laws themselves: {noted.map((c) => c.name).join(", ")}. They never change a setting. You can read them in the <Link href="/check">scope check</Link>.</li>
        </ul>
      </Part>

      <Part id="sources" title="Sources">
        <ul className="measure space-y-3">
          <li><Out href={DIRECTIVE_URL}>Directive (EU) 2023/970 on EUR-Lex</Out>. The source of every rule marked with an article.</li>
          {SECONDARY.map((s) => <li key={s.url}><Out href={s.url}>{s.name}</Out>. {s.use}</li>)}
        </ul>
      </Part>
    </div>
  );
}
