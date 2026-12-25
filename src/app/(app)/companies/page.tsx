import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { formatDate } from "@/components/format";
import { COUNTRIES, countryName } from "@/rules/countries";
import { listCompanies } from "@/server/companies";
import { requireUser } from "@/server/session";
import { createCompanyAction } from "./actions";

export const metadata: Metadata = { title: "Companies" };

export default async function Companies() {
  const user = await requireUser();
  const companies = listCompanies(user.id);
  return (
    <main id="main" className="mx-auto grid w-full max-w-[82rem] gap-12 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_22rem]">
      <section>
        <h1>Companies</h1>
        {companies.length === 0 ? (
          <p className="measure mt-4">
            Add the company you are reporting on. Each company keeps its own payroll data, settings and reports.
          </p>
        ) : (
          <div className="scroll-x mt-6">
            <table className="ledger">
              <thead>
                <tr><th>Company</th><th>Country</th><th className="r">Workers</th><th>First report</th></tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.id}>
                    <td className="text-base font-semibold"><Link href={`/c/${c.id}`}>{c.name}</Link></td>
                    <td>{countryName(c.country)}</td>
                    <td className="r">{c.headcount.toLocaleString("en-GB")}</td>
                    <td>{c.settings.firstReportDate ? formatDate(c.settings.firstReportDate) : "No duty under the Directive"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {!user.isDemo && (
        <section aria-labelledby="add">
          <h2 id="add">Add a company</h2>
          <ActionForm action={createCompanyAction} className="mt-5 space-y-5">
            <TextField name="name" label="Company name" required maxLength={120} />
            <SelectField
              name="country"
              label="Country"
              placeholder="Choose a country"
              options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
              required
            />
            <TextField
              name="headcount"
              label="Number of workers"
              hint="Count them the way your national law says. This decides when a first report is due."
              type="number"
              inputMode="numeric"
              min={1}
              required
            />
            <FormMessage />
            <SubmitButton busy="Adding...">Add company</SubmitButton>
          </ActionForm>
        </section>
      )}
    </main>
  );
}
