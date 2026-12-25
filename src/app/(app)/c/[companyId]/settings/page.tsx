import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DeleteForm } from "@/components/delete-form";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { formatDate, plural } from "@/components/format";
import { CountryNoteBlock, ReportingLine } from "@/components/scope-notes";
import { CompanyShell } from "@/components/shell";
import { COUNTRIES } from "@/rules/countries";
import {
  describeSettings, FLAG_BASIS, FLAG_DIRECTION, HEADLINE_PAY, HOURS_BASIS, QUARTILE_TIES, SMALL_GROUP_RULE, STATUS_LABEL, VARIABLE_BASE,
} from "@/rules/describe";
import { againstDirective, LOOSE_TEXT, type LimitedKey } from "@/rules/limits";
import type { Settings } from "@/rules/settings";
import { listAudit } from "@/server/audit";
import { listDatasets } from "@/server/companies";
import { requireCompany } from "@/server/guard";
import { deleteCompanyAction, deleteDatasetAction, deleteRowsAction, saveSettingsAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const LOG_LENGTH = 100;
const choices = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const time = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export default async function SettingsPage({ params }: PageProps<"/c/[companyId]/settings">) {
  const { user, company } = await requireCompany((await params).companyId);
  const s = company.settings;
  const datasets = listDatasets(company.id);
  const log = listAudit(company.id, LOG_LENGTH);
  const status = new Map(describeSettings(s).map((l) => [l.key, STATUS_LABEL[l.status]]));

  /** One setting: the control on the left, where its value comes from on the right. */
  const rule = (key: keyof Settings, control: ReactNode, why: ReactNode) => {
    const loose = (key === "flagThresholdBps" || key === "remedyMonths" || key === "infoReply") && againstDirective(s, key as LimitedKey) === "looser";
    return (
      <div className="grid gap-x-10 gap-y-2 border-b border-rule py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <div className="max-w-md">{control}</div>
        <div className="text-[0.9375rem]">
          <p className={`font-semibold ${loose ? "text-flag" : ""}`}>{status.get(key)}</p>
          <p className="text-muted">{loose ? LOOSE_TEXT[key as LimitedKey] : why}</p>
        </div>
      </div>
    );
  };

  return (
    <CompanyShell company={company} dataset={datasets[0] ?? null} current="settings">
      <h1>Settings</h1>
      <p className="measure mt-3">
        A change applies at once to every figure that is worked out from pay rows. Saved reports keep the settings they were saved with.
        National law decides several of these, so each one says where its value comes from.
      </p>

      <ActionForm action={saveSettingsAction.bind(null, company.id)} className="mt-9 max-w-[58rem]">
        <section aria-labelledby="company">
          <h2 id="company">Company</h2>
          <div className="mt-4 grid gap-x-10 gap-y-5 border-b border-rule pb-6 md:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
            <div className="max-w-md space-y-5">
              <TextField name="name" label="Company name" defaultValue={company.name} maxLength={120} />
              <SelectField name="country" label="Country" defaultValue={company.country} options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} />
              <TextField name="headcount" label="Number of workers" hint="Count them the way your national law says." inputMode="numeric" defaultValue={company.headcount} />
            </div>
            <div className="space-y-4 text-[0.9375rem]">
              <ReportingLine headcount={company.headcount} />
              <CountryNoteBlock country={company.country} />
            </div>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="reporting">
          <h2 id="reporting">Reporting</h2>
          {rule(
            "periodStart",
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="periodStart" label="Period starts" type="date" defaultValue={s.periodStart} />
              <TextField name="periodEnd" label="Period ends" type="date" defaultValue={s.periodEnd} />
            </div>,
            "The Directive covers the previous calendar year. Some countries start with a shorter one. This is filled in for your next import; files you already have keep their own period.",
          )}
          {rule(
            "firstReportDate",
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField key={s.firstReportDate} name="firstReportDate" label="First report by" type="date" defaultValue={s.firstReportDate ?? ""} />
              <TextField key={`every-${s.frequencyYears}`} name="frequencyYears" label="Then every (years)" inputMode="numeric" defaultValue={s.frequencyYears ?? ""} />
            </div>,
            "Set from the number of workers (Article 9(2) to (4)). Clear both if you have no duty to report.",
          )}
        </section>

        <section className="mt-10" aria-labelledby="flag">
          <h2 id="flag">The flag</h2>
          {rule(
            "flagThresholdBps",
            <TextField name="flagThreshold" label="Flag a category at (%)" hint="A gap of exactly this size is flagged." inputMode="decimal" defaultValue={s.flagThresholdBps / 100} />,
            "\"At least 5 %\" in the average pay level (Article 10(1)(a)).",
          )}
          {rule(
            "flagBasis",
            <SelectField name="flagBasis" label="Pay tested against the flag" defaultValue={s.flagBasis} options={choices(FLAG_BASIS)} />,
            "The Directive says \"average pay level\" without naming the parts of pay.",
          )}
          {rule(
            "flagDirection",
            <SelectField name="flagDirection" label="Direction of the flag" defaultValue={s.flagDirection} options={choices(FLAG_DIRECTION)} />,
            "The text speaks of a difference and names no direction.",
          )}
          {rule(
            "remedyMonths",
            <TextField name="remedyMonths" label="Time to remedy after the report (months)" inputMode="numeric" defaultValue={s.remedyMonths} />,
            "Counted from the date the report was submitted (Article 10(1)(c)).",
          )}
        </section>

        <section className="mt-10" aria-labelledby="pay">
          <h2 id="pay">How pay is worked out</h2>
          {rule(
            "headlinePay",
            <SelectField name="headlinePay" label="Headline figure for (a) to (d)" defaultValue={s.headlinePay} options={choices(HEADLINE_PAY)} />,
            "Pay level means gross annual pay and the corresponding gross hourly pay (Article 3(1)(b)). Both are always shown; this one comes first.",
          )}
          {rule(
            "hoursBasis",
            <SelectField name="hoursBasis" label="Hours used for hourly pay" defaultValue={s.hoursBasis} options={choices(HOURS_BASIS)} />,
            "The Directive does not say which hours to divide by.",
          )}
          {rule(
            "variableBase",
            <SelectField name="variableBase" label="Who counts in variable pay" defaultValue={s.variableBase} options={choices(VARIABLE_BASE)} />,
            "Measures (b) and (d). The Directive does not say whether people without variable pay count as 0.",
          )}
          {rule(
            "quartileTies",
            <SelectField name="quartileTies" label="Equal pay on a quarter boundary" defaultValue={s.quartileTies} options={choices(QUARTILE_TIES)} />,
            "Measure (f). The Directive gives no rule for people who earn the same.",
          )}
          <p className="measure mt-4">
            Job scoring weights and the band width are on the <Link href={datasets[0] ? `/c/${company.id}/d/${datasets[0].id}/jobs` : `/c/${company.id}/import`}>Group page</Link>, next to the jobs they change.
          </p>
        </section>

        <section className="mt-10 scroll-mt-6" aria-labelledby="small-groups">
          <h2 id="small-groups" className="scroll-mt-6">Small groups</h2>
          {rule(
            "smallGroupRule",
            <SelectField name="smallGroupRule" label="May you hold back figures that point to one person?" defaultValue={s.smallGroupRule} options={choices(SMALL_GROUP_RULE)} />,
            "Countries may let only the representatives, the inspectorate or the equality body see such figures (Article 12(3)). Until you choose, the worker version and the letters wait where a group is this small.",
          )}
          {rule(
            "minGroupSize",
            <TextField name="minGroupSize" label="Smallest group shown, for each sex (people)" inputMode="numeric" defaultValue={s.minGroupSize} />,
            "The Directive gives no number.",
          )}
        </section>

        <section className="mt-10" aria-labelledby="requests">
          <h2 id="requests">Information requests</h2>
          {rule(
            "infoReply",
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="infoReplyValue" label="Reply within" inputMode="numeric" defaultValue={s.infoReply.value} />
              <SelectField name="infoReplyUnit" label="Counted in" defaultValue={s.infoReply.unit} options={choices({ months: "Months", days: "Days" })} />
            </div>,
            "At most two months from the request (Article 7(4)). National law can be shorter. Requests already logged keep their due date.",
          )}
        </section>

        <section className="mt-10" aria-labelledby="storage">
          <h2 id="storage">Storage time</h2>
          {rule(
            "retentionDays",
            <TextField name="retentionDays" label="Delete pay rows after (days)" hint="Counted from the day of the import, 30 to 1825." inputMode="numeric" defaultValue={s.retentionDays} />,
            "Saved reports stay until you delete them. They hold averages and counts, with no worker codes, because representatives and authorities can ask for the previous four years (Article 9(9)).",
          )}
        </section>

        <div className="sticky bottom-0 mt-8 border-t border-ink bg-paper py-3">
          <FormMessage />
          <SubmitButton>Save settings</SubmitButton>
        </div>
      </ActionForm>

      <section className="mt-14 max-w-[58rem]" aria-labelledby="delete">
        <h2 id="delete" className="scroll-mt-6">Delete data</h2>
        <p className="measure mt-3">
          Deleting removes the data from this server&apos;s database and cannot be undone. EvenBand cannot reach backups of the server, or files and
          printouts you saved elsewhere. Those are yours to delete.
        </p>
        {datasets.map((d) => {
          const ids = { companyId: company.id, datasetId: d.id };
          return (
            <div key={d.id} className="mt-7">
              <h3>{d.label}</h3>
              <p className="hint">
                {plural(d.rowsTotal, "worker")}, {formatDate(d.periodStart)} to {formatDate(d.periodEnd)}.{" "}
                {d.rowsDeletedAt ? `Pay rows deleted on ${formatDate(d.rowsDeletedAt)}.` : `Pay rows will be deleted on ${formatDate(d.deleteRowsAfter)}.`}
              </p>
              <div className="mt-2 border-t border-rule">
                {!d.rowsDeletedAt && (
                  <DeleteForm title="Delete the pay rows only" expected={d.label} what="file name" button="Delete the pay rows" action={deleteRowsAction.bind(null, ids)}>
                    <p>
                      Every worker in this file and every saved pay scenario goes. Job scores, recorded reasons and saved reports stay.
                      Information requests keep their dates, but no longer point to a worker.
                    </p>
                  </DeleteForm>
                )}
                <DeleteForm title="Delete the whole file" expected={d.label} what="file name" button="Delete the file" action={deleteDatasetAction.bind(null, ids)}>
                  <p>Workers, job scores, recorded reasons, scenarios and the information requests that point to this file go. Saved reports stay, and you can delete each one on its own page.</p>
                </DeleteForm>
              </div>
            </div>
          );
        })}
        <div className="mt-7">
          <h3>{company.name}</h3>
          <div className="mt-2 border-t border-rule">
            <DeleteForm
              title={user.isDemo ? "Delete this sample workspace now" : "Delete the company"}
              expected={company.name}
              what="company name"
              button={user.isDemo ? "Delete the sample" : "Delete the company"}
              action={deleteCompanyAction.bind(null, company.id)}
            >
              <p>Every file, saved report, information request, setting and the activity log below go.{user.isDemo && " You are signed out of the sample."}</p>
            </DeleteForm>
          </div>
          {!user.isDemo && <p className="hint mt-3">To delete your account and all its companies, go to <Link href="/account">your account</Link>.</p>}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="log">
        <h2 id="log">Activity log</h2>
        <p className="measure mt-3">Imports, downloads, deletions and changes. It never holds pay figures or worker codes.{log.length === LOG_LENGTH && ` The latest ${LOG_LENGTH} entries are shown.`}</p>
        <div className="scroll-x mt-3 max-w-[58rem]">
          <table className="ledger">
            <thead><tr><th>When</th><th>What happened</th><th>Who</th></tr></thead>
            <tbody>
              {log.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{time.format(new Date(e.at))}</td>
                  <td>{e.detail}</td>
                  <td className="whitespace-nowrap">{e.userId ? "You" : "Automatic"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </CompanyShell>
  );
}
