import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { formatDate } from "@/components/format";
import { PrintButton } from "@/components/print-button";
import { SheetFoot, SheetHead } from "@/components/report-sheet";
import { RequestState } from "@/components/request-state";
import { CompanyShell } from "@/components/shell";
import { localToday } from "@/engine/dates";
import { isFullYear, type PayLevel } from "@/report/letter";
import { money } from "@/report/present";
import { RESTRICTED_TEXT, RULE_NOT_CHOSEN_TEXT } from "@/rules/privacy";
import { categoryLabel } from "@/server/analysis";
import { listDatasets } from "@/server/companies";
import { requireRequest } from "@/server/guard";
import { CHANNELS, requestLetter, type RequestLetter } from "@/server/requests";
import { answerAction, deleteRequestAction } from "../../actions";

export const metadata: Metadata = { title: "Reply to an information request" };

export default async function LetterPage({ params }: PageProps<"/c/[companyId]/requests/[requestId]/letter">) {
  const ids = await params;
  const { company, request: r } = await requireRequest(ids.companyId, ids.requestId);
  const letter = requestLetter(company, r);
  const dataset = letter.state === "rows_deleted" ? (listDatasets(company.id)[0] ?? null) : letter.dataset;
  const today = localToday();

  return (
    <CompanyShell company={company} dataset={dataset} current="requests">
      <div className="no-print max-w-[56rem]">
        <p><Link href={`/c/${company.id}/requests`}>All requests</Link></p>
        <h1 className="mt-3">{r.code ? `Request about ${r.code}` : "Request about a deleted worker"}</h1>
        <dl className="mt-5 grid gap-x-8 gap-y-4 border-y border-rule py-4 sm:grid-cols-2 md:grid-cols-4">
          <Fact name="Received">{formatDate(r.receivedOn)}</Fact>
          <Fact name="Asked by">{CHANNELS[r.channel]}</Fact>
          <Fact name="Reply due">{formatDate(r.dueOn)}</Fact>
          <Fact name="State"><RequestState dueOn={r.dueOn} answeredOn={r.answeredOn} today={today} />{r.answeredOn && ` on ${formatDate(r.answeredOn)}`}</Fact>
        </dl>
      </div>

      <div className="mt-8">
        {letter.state === "ready" ? (
          <Reply company={company.name} code={r.code!} receivedOn={r.receivedOn} today={today} letter={letter} channel={r.channel} />
        ) : (
          <div className="measure space-y-4">
            <h2>{letter.state === "rows_deleted" ? "No letter can be made" : "The letter is on hold"}</h2>
            {letter.state === "rows_deleted" && (
              <p>The pay rows this request points to were deleted, so EvenBand cannot produce the figures. Answer from your payroll system, then mark the request as answered.</p>
            )}
            {letter.state === "blocked" && (
              <>
                <p>{RULE_NOT_CHOSEN_TEXT}</p>
                <p>
                  In {categoryLabel(letter.dataset, letter.categoryKey!)} fewer than {company.settings.minGroupSize} women or men work, so an average could show what one person earns.
                </p>
                <p><Link className="btn btn-main" href={`/c/${company.id}/settings#small-groups`}>Choose the rule</Link></p>
              </>
            )}
            {letter.state === "no_category" && (
              <p>
                This worker&apos;s job has no band yet, so there is no category to compare with. <Link href={`/c/${company.id}/d/${letter.dataset.id}/jobs`}>Score the remaining jobs</Link>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="no-print mt-10 max-w-[56rem] border-t border-rule pt-6">
        <ActionForm action={answerAction.bind(null, ids)} className="max-w-[20rem] space-y-4">
          <FormMessage />
          <TextField name="answeredOn" label={r.answeredOn ? "Change the reply date" : "Reply given on"} type="date" min={r.receivedOn} max={today} defaultValue={r.answeredOn ?? today} />
          <SubmitButton className="btn">{r.answeredOn ? "Save date" : "Mark as answered"}</SubmitButton>
        </ActionForm>
        <ActionForm action={deleteRequestAction.bind(null, ids)} confirmText="Delete this request from the log? This cannot be undone." className="mt-8">
          <SubmitButton className="btn btn-danger" busy="Deleting...">Delete this request</SubmitButton>
        </ActionForm>
      </div>
    </CompanyShell>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div><dt className="hint">{name}</dt><dd className="font-semibold">{children}</dd></div>
);

function Reply({ company, code, receivedOn, today, letter, channel }: {
  company: string; code: string; receivedOn: string; today: string; letter: Extract<RequestLetter, { state: "ready" }>; channel: keyof typeof CHANNELS;
}) {
  const { dataset, own, averages } = letter;
  const label = categoryLabel(dataset, letter.categoryKey!);
  const cash = (amount: string) => money(amount, dataset.currency);
  const full = isFullYear(dataset.periodStart, dataset.periodEnd);
  const period = full ? "Gross annual pay" : "Gross pay in the reference period";
  const line = (name: string, level: PayLevel | null) => (
    <tr>
      <td className="font-semibold">{name}</td>
      {level ? (
        <><td className="r">{cash(level.period)}</td><td className="r">{level.hourly ? cash(level.hourly) : "No paid hours"}</td></>
      ) : (
        <td colSpan={2}>Nobody in this category</td>
      )}
    </tr>
  );

  return (
    <>
      <div className="no-print mb-8 max-w-[56rem] space-y-4">
        {averages.shown && averages.warn && (
          <p className="note note-flag">
            <strong>Read this before you send it.</strong> So few women or men work in {label} that the averages may show what one person earns.
            They are in the letter because your setting says national law does not let you hold them back.
          </p>
        )}
        {!averages.shown && channel !== "worker" && (
          <p className="note">The averages are left out because your national law lets you hold them back for small groups. Representatives and equality bodies may still receive them (Article 12(3)).</p>
        )}
        {!full && <p className="note">Article 7 speaks of gross annual pay. Your file covers a shorter period, so the letter names the period instead of a year.</p>}
        <PrintButton />
        <p className="hint">The letter holds one person&apos;s pay. Hand it over in a way that only this person can read, and offer another format if they need one, for example large print or a file a screen reader can read (Article 8).</p>
      </div>

      <article className="sheet">
        <SheetHead
          title="Your pay and the average pay in your category"
          sample={dataset.isSample}
          lines={
            <>
              <p className="head text-lg">{company}</p>
              <p className="mt-1">To the worker with code {code}. {formatDate(today)}.</p>
            </>
          }
        />
        <div className="measure mt-6 space-y-3">
          <p>
            On {formatDate(receivedOn)} {channel === "worker" ? "you" : channel === "representative" ? "your workers' representatives" : "an equality body"} asked us for information about your pay
            {channel === "worker" ? "" : " on your behalf"}. This is our reply under Article 7 of Directive (EU) 2023/970.
          </p>
          <p>
            Your category is <strong>{label}</strong>, the group of workers here who do the same work as you or work of equal value.
            All amounts are gross and cover {formatDate(dataset.periodStart)} to {formatDate(dataset.periodEnd)}.
          </p>
        </div>

        <div className="scroll-x mt-6">
          <table className="ledger">
            <thead><tr><th>Pay level</th><th className="r">{period}</th><th className="r">Gross hourly pay</th></tr></thead>
            <tbody>
              {line("You", own)}
              {averages.shown ? (
                <>{line(`Women in ${label}, average`, averages.women)}{line(`Men in ${label}, average`, averages.men)}</>
              ) : (
                <tr><td className="font-semibold">Women and men in {label}, average</td><td colSpan={2}>{RESTRICTED_TEXT}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="measure mt-6 space-y-3">
          <p>
            Your {full ? "annual pay" : "pay in the period"} is made up of {cash(own.base)} basic pay and {cash(own.variable)} variable pay, such as bonuses and overtime.
            Hourly pay is pay divided by paid hours, worked out for each person first and then averaged.
          </p>
          <p>You can ask us to explain or complete these figures, and we will give you a reasoned answer (Article 7(2)). You can also ask through your workers&apos; representatives or an equality body.</p>
          {averages.shown && (
            <p>Please use the averages only to exercise your right to equal pay (Article 7(6)). You are free to tell others what you earn yourself (Article 7(5)).</p>
          )}
        </div>
        <SheetFoot />
      </article>
    </>
  );
}
