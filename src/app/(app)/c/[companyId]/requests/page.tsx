import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { formatDate, plural } from "@/components/format";
import { RequestState } from "@/components/request-state";
import { CompanyShell } from "@/components/shell";
import { localToday } from "@/engine/dates";
import { listDatasets } from "@/server/companies";
import { requireCompany } from "@/server/guard";
import { CHANNELS, listRequests } from "@/server/requests";
import { logRequestAction } from "./actions";

export const metadata: Metadata = { title: "Information requests" };

export default async function RequestsPage({ params }: PageProps<"/c/[companyId]/requests">) {
  const { company } = await requireCompany((await params).companyId);
  const root = `/c/${company.id}/requests`;
  const datasets = listDatasets(company.id);
  const usable = datasets.filter((d) => !d.rowsDeletedAt);
  const requests = listRequests(company);
  const today = localToday();
  const { value, unit } = company.settings.infoReply;

  return (
    <CompanyShell company={company} dataset={datasets[0] ?? null} current="requests">
      <h1>Information requests</h1>
      <p className="measure mt-3">
        A worker can ask in writing for their own pay level and the average pay levels of women and of men in their category (Article 7). This applies to employers of any size.
        The reply is due within {plural(value, unit === "months" ? "month" : "day")} of the request.
      </p>

      <section className="mt-8">
        <h2>Log</h2>
        {requests.length === 0 ? (
          <p className="mt-3 text-muted">No requests yet. When one arrives, log it below and EvenBand works out the due date and the letter.</p>
        ) : (
          <div className="scroll-x mt-3">
            <table className="ledger">
              <thead><tr><th>Worker code</th><th>Received</th><th>Asked by</th><th>Reply due</th><th>State</th><th>Reply</th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.code ?? <span className="font-normal text-muted">Pay rows deleted</span>}</td>
                    <td>{formatDate(r.receivedOn)}</td>
                    <td>{CHANNELS[r.channel]}</td>
                    <td>{formatDate(r.dueOn)}</td>
                    <td><RequestState dueOn={r.dueOn} answeredOn={r.answeredOn} today={today} />{r.answeredOn && ` on ${formatDate(r.answeredOn)}`}</td>
                    <td><Link href={`${root}/${r.id}/letter`} aria-label={`Open the reply${r.code ? ` for ${r.code}` : ""}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-12 grid gap-x-14 gap-y-12 md:grid-cols-[minmax(0,26rem)_minmax(0,24rem)]">
        <section>
          <h2>Log a request</h2>
          {usable.length === 0 ? (
            <p className="mt-3">
              A reply needs a payroll file with its pay rows. <Link href={`/c/${company.id}/import`}>Import a file</Link>
            </p>
          ) : (
            <ActionForm action={logRequestAction.bind(null, company.id)} className="mt-4 space-y-4">
              <FormMessage />
              <SelectField name="datasetId" label="Payroll file" defaultValue={usable[0]!.id} options={usable.map((d) => ({ value: d.id, label: d.label }))} />
              <TextField name="code" label="Worker code" hint="As it appears in the payroll file." autoComplete="off" spellCheck={false} maxLength={100} />
              <TextField name="receivedOn" label="Received on" type="date" max={today} defaultValue={today} />
              <SelectField name="channel" label="Who asked" options={Object.entries(CHANNELS).map(([value, label]) => ({ value, label }))} />
              <SubmitButton>Log request</SubmitButton>
            </ActionForm>
          )}
        </section>
        <section>
          <h2>Tell everyone once a year</h2>
          <p className="mt-3">
            Employers inform all workers every year about their right to this information and how to ask for it (Article 7(3)). The notice is ready to print once you add who to contact.
          </p>
          <Link className="btn mt-4" href={`${root}/notice`}>Open the yearly notice</Link>
        </section>
      </div>
    </CompanyShell>
  );
}
